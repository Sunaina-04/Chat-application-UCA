import { verifyToken } from '../config/jwt.js';
import { store } from '../services/store.js';
import { logger } from '../utils/logger.js';

export const registerSocketHandlers = (io) => {
  // Authentication middleware for Socket.IO
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace('Bearer ', '');
      if (!token) {
        return next(new Error('Authentication token required for Socket.IO'));
      }

      const decoded = verifyToken(token);
      if (!decoded || !decoded.userId) {
        return next(new Error('Invalid socket token'));
      }

      const user = await store.getUserById(decoded.userId);
      if (!user) {
        return next(new Error('User not found'));
      }

      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user._id;
    const username = socket.user.username;

    logger.info(`⚡ Socket connected: ${username} (${userId}) [Socket ID: ${socket.id}]`);

    // 1. Join personal room for notifications & direct updates
    socket.join(`user:${userId}`);

    // Update user status to online
    await store.setUserStatus(userId, 'online');
    io.emit('user_online', { userId, status: 'online' });

    // 2. Room / Conversation Room Join & Leave (Authorized)
    socket.on('join_conversation', async ({ conversationId }, callback) => {
      if (!conversationId) return;
      const conv = await store.getConversationById(conversationId);
      if (!conv || !conv.participants.includes(userId)) {
        logger.warn(`Unauthorized join_conversation attempt by ${username} (${userId}) for conversation ${conversationId}`);
        if (callback) callback({ error: 'Unauthorized to join this conversation.' });
        return;
      }
      const roomKey = `private-chat:${conversationId}`;
      socket.join(roomKey);
      logger.info(`User ${username} joined ${roomKey}`);
      if (callback) callback({ success: true });
    });

    socket.on('leave_conversation', ({ conversationId }) => {
      if (!conversationId) return;
      const roomKey = `private-chat:${conversationId}`;
      socket.leave(roomKey);
    });

    socket.on('join_room', async ({ roomId }, callback) => {
      if (!roomId) return;
      const room = await store.getRoomById(roomId);
      if (!room || !(await store.isGroupMember(room.groupId, userId))) {
        logger.warn(`Unauthorized join_room attempt by ${username} (${userId}) for room ${roomId}`);
        if (callback) callback({ error: 'Unauthorized to join this room.' });
        return;
      }
      const roomKey = `group-room:${roomId}`;
      socket.join(roomKey);
      logger.info(`User ${username} joined ${roomKey}`);
      if (callback) callback({ success: true });
    });

    socket.on('leave_room', ({ roomId }) => {
      if (!roomId) return;
      const roomKey = `group-room:${roomId}`;
      socket.leave(roomKey);
    });

    // 3. Sending Messages
    socket.on('send_message', async (data, callback) => {
      try {
        const { conversationId, roomId, content, parentMessageId, attachments } = data;

        if (!content && (!attachments || attachments.length === 0)) {
          if (callback) callback({ error: 'Message cannot be empty.' });
          return;
        }

        // Authorization check matching REST controllers
        if (conversationId) {
          const conv = await store.getConversationById(conversationId);
          if (!conv || !conv.participants.includes(userId)) {
            if (callback) callback({ error: 'Unauthorized to send message to this conversation.' });
            return;
          }
        } else if (roomId) {
          const room = await store.getRoomById(roomId);
          if (!room || !(await store.isGroupMember(room.groupId, userId))) {
            if (callback) callback({ error: 'Unauthorized to send message to this room.' });
            return;
          }
        }

        const message = await store.createMessage({
          conversationId,
          roomId,
          senderId: userId,
          content,
          parentMessageId,
          attachments,
        });

        // Broadcast to specific conversation or topic room
        if (roomId) {
          const roomKey = `group-room:${roomId}`;
          io.to(roomKey).emit('receive_message', { message, roomId });
        } else if (conversationId) {
          const roomKey = `private-chat:${conversationId}`;
          io.to(roomKey).emit('receive_message', { message, conversationId });

          // Also notify other participants on their user channel if not in active conversation room
          const conv = await store.getConversationById(conversationId);
          if (conv) {
            conv.participants.forEach(pId => {
              if (pId !== userId) {
                io.to(`user:${pId}`).emit('conversation_updated', {
                  conversationId,
                  lastMessage: message,
                  unreadCount: (conv.unreadCounts && conv.unreadCounts[pId]) || 1,
                });
              }
            });
          }
        }

        if (callback) callback({ success: true, message });
      } catch (err) {
        logger.error(`send_message error: ${err.message}`);
        if (callback) callback({ error: err.message });
      }
    });

    // 4. Typing Indicators
    socket.on('typing_start', async ({ conversationId, roomId }) => {
      const payload = { userId, username, conversationId, roomId };
      if (roomId) {
        const room = await store.getRoomById(roomId);
        if (!room || !(await store.isGroupMember(room.groupId, userId))) return;
        socket.to(`group-room:${roomId}`).emit('typing_start', payload);
      } else if (conversationId) {
        const conv = await store.getConversationById(conversationId);
        if (!conv || !conv.participants.includes(userId)) return;
        socket.to(`private-chat:${conversationId}`).emit('typing_start', payload);
      }
    });

    socket.on('typing_stop', async ({ conversationId, roomId }) => {
      const payload = { userId, username, conversationId, roomId };
      if (roomId) {
        const room = await store.getRoomById(roomId);
        if (!room || !(await store.isGroupMember(room.groupId, userId))) return;
        socket.to(`group-room:${roomId}`).emit('typing_stop', payload);
      } else if (conversationId) {
        const conv = await store.getConversationById(conversationId);
        if (!conv || !conv.participants.includes(userId)) return;
        socket.to(`private-chat:${conversationId}`).emit('typing_stop', payload);
      }
    });

    // 5. Message Edit
    socket.on('message_edit', async ({ messageId, content }, callback) => {
      try {
        const updated = await store.editMessage(messageId, userId, content);
        const targetRoom = updated.roomId ? `group-room:${updated.roomId}` : `private-chat:${updated.conversationId}`;
        io.to(targetRoom).emit('message_edited', { message: updated });
        if (callback) callback({ success: true, message: updated });
      } catch (err) {
        if (callback) callback({ error: err.message });
      }
    });

    // 6. Message Delete
    socket.on('message_delete', async ({ messageId, deleteForEveryone }, callback) => {
      try {
        const result = await store.deleteMessage(messageId, userId, deleteForEveryone);
        if (deleteForEveryone) {
          const targetRoom = result.message.roomId ? `group-room:${result.message.roomId}` : `private-chat:${result.message.conversationId}`;
          io.to(targetRoom).emit('message_deleted', {
            messageId,
            deleteForEveryone: true,
            message: result.message,
          });
        } else {
          socket.emit('message_deleted', {
            messageId,
            deleteForEveryone: false,
          });
        }
        if (callback) callback({ success: true });
      } catch (err) {
        if (callback) callback({ error: err.message });
      }
    });

    // 7. Reactions
    socket.on('reaction_toggle', async ({ messageId, emoji }, callback) => {
      try {
        const updated = await store.toggleReaction(messageId, userId, emoji);
        const targetRoom = updated.roomId ? `group-room:${updated.roomId}` : `private-chat:${updated.conversationId}`;
        io.to(targetRoom).emit('reaction_updated', { message: updated });
        if (callback) callback({ success: true, message: updated });
      } catch (err) {
        if (callback) callback({ error: err.message });
      }
    });

    // 8. Pin/Unpin Message
    socket.on('message_pin', async ({ messageId }, callback) => {
      try {
        const updated = await store.togglePinMessage(messageId, userId);
        const targetRoom = updated.roomId ? `group-room:${updated.roomId}` : `private-chat:${updated.conversationId}`;
        io.to(targetRoom).emit('message_pinned', { message: updated });
        if (callback) callback({ success: true, message: updated });
      } catch (err) {
        if (callback) callback({ error: err.message });
      }
    });

    // 8.1 Poll Vote & Close
    socket.on('poll_vote', async ({ messageId, optionId }, callback) => {
      try {
        const updated = await store.votePoll(messageId, userId, optionId);
        const targetRoom = updated.roomId ? `group-room:${updated.roomId}` : `private-chat:${updated.conversationId}`;
        io.to(targetRoom).emit('poll_updated', { message: updated });
        if (callback) callback({ success: true, message: updated });
      } catch (err) {
        if (callback) callback({ error: err.message });
      }
    });

    socket.on('poll_close', async ({ messageId }, callback) => {
      try {
        const updated = await store.closePoll(messageId, userId);
        const targetRoom = updated.roomId ? `group-room:${updated.roomId}` : `private-chat:${updated.conversationId}`;
        io.to(targetRoom).emit('poll_updated', { message: updated });
        if (callback) callback({ success: true, message: updated });
      } catch (err) {
        if (callback) callback({ error: err.message });
      }
    });

    // 9. Delivered & Read Receipts
    socket.on('message_read', async ({ conversationId }) => {
      if (!conversationId) return;
      const conv = await store.getConversationById(conversationId);
      if (!conv || !conv.participants.includes(userId)) return;
      await store.markConversationRead(conversationId, userId);
      socket.to(`private-chat:${conversationId}`).emit('messages_read_by_user', {
        conversationId,
        userId,
        readAt: new Date(),
      });
    });

    // 9. Disconnect handling
    socket.on('disconnect', async () => {
      logger.info(`🔌 Socket disconnected: ${username} (${userId})`);
      await store.setUserStatus(userId, 'offline');
      io.emit('user_offline', { userId, lastSeen: new Date() });
    });
  });
};
