import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Conversation from '../models/Conversation.js';
import Group from '../models/Group.js';
import GroupMember from '../models/GroupMember.js';
import Room from '../models/Room.js';
import Message from '../models/Message.js';
import Notification from '../models/Notification.js';
import { logger } from '../utils/logger.js';

const isValidId = (id) => Boolean(id && mongoose.Types.ObjectId.isValid(String(id)));
const toId = (val) => (val ? String(val._id || val) : null);

const sanitizeUser = (userDoc, onlineUsers) => {
  if (!userDoc) return null;
  const obj = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  const id = toId(obj._id);
  const { passwordHash, __v, ...safe } = obj;
  return {
    ...safe,
    _id: id,
    isOnline: onlineUsers.has(id),
  };
};

class MongoStore {
  constructor() {
    this.onlineUsers = new Set();
  }

  async seedDemoDataIfEmpty() {
    if (process.env.NODE_ENV === 'production' && process.env.ENABLE_DEMO_ACCOUNTS !== 'true') {
      return;
    }
    const existingCount = await User.countDocuments();
    if (existingCount > 0) return;

    const demoPassword = process.env.DEMO_USER_PASSWORD || crypto.randomBytes(16).toString('hex');
    const passwordHash = await bcrypt.hash(demoPassword, 10);

    const demoUsers = await User.insertMany([
      {
        username: 'Soham',
        email: 'soham@chatspace.dev',
        passwordHash,
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
        bio: 'Full-Stack Dev & System Architect',
        status: 'offline',
      },
      {
        username: 'Rahul',
        email: 'rahul@chatspace.dev',
        passwordHash,
        avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150&auto=format&fit=crop&q=80',
        bio: 'Frontend Engineer & UI Designer',
        status: 'offline',
      },
      {
        username: 'Aman',
        email: 'aman@chatspace.dev',
        passwordHash,
        avatar: 'https://images.unsplash.com/photo-1527980965255-d3b416303d12?w=150&auto=format&fit=crop&q=80',
        bio: 'Cloud Architect & DevOps',
        status: 'offline',
      },
      {
        username: 'Priya',
        email: 'priya@chatspace.dev',
        passwordHash,
        avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
        bio: 'Product Manager & Strategist',
        status: 'offline',
      },
    ]);

    const soham = demoUsers[0];
    const group = await Group.create({
      name: 'ChatSpace Workspace',
      description: 'Default workspace for team discussions',
      image: 'https://api.dicebear.com/7.x/identicon/svg?seed=ChatSpace',
      ownerId: soham._id,
    });

    await GroupMember.insertMany(
      demoUsers.map((u, idx) => ({
        groupId: group._id,
        userId: u._id,
        role: idx === 0 ? 'owner' : 'member',
      }))
    );

    await Room.create({
      groupId: group._id,
      name: 'general',
      description: 'General discussions for this group',
      visibility: 'public',
      createdBy: soham._id,
    });

    logger.info('✨ Seeded initial demo users and workspace into MongoDB.');
  }

  // --- Users ---
  async getUserById(id) {
    if (!isValidId(id)) return null;
    const user = await User.findById(id).lean();
    return sanitizeUser(user, this.onlineUsers);
  }

  async getUserByEmail(email) {
    if (!email) return null;
    const user = await User.findOne({ email: email.toLowerCase().trim() }).lean();
    if (!user) return null;
    return { ...user, _id: toId(user._id) };
  }

  async getUserByUsername(username) {
    if (!username) return null;
    const escaped = username.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const user = await User.findOne({ username: new RegExp(`^${escaped}$`, 'i') }).lean();
    if (!user) return null;
    return { ...user, _id: toId(user._id) };
  }

  async createUser(userData) {
    const user = await User.create({
      username: userData.username,
      email: userData.email.toLowerCase().trim(),
      passwordHash: userData.passwordHash,
      avatar: userData.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(userData.username)}`,
      bio: userData.bio || 'Available on ChatSpace',
      status: 'online',
      lastSeen: new Date(),
    });
    const id = toId(user._id);
    this.onlineUsers.add(id);
    return sanitizeUser(user, this.onlineUsers);
  }

  async searchUsers(query, excludeUserId = null) {
    const q = (query || '').trim();
    const filter = {};
    if (isValidId(excludeUserId)) {
      filter._id = { $ne: excludeUserId };
    }
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ username: regex }, { email: regex }];
    }
    const users = await User.find(filter).limit(50).lean();
    return users.map((u) => sanitizeUser(u, this.onlineUsers));
  }

  async getAllUsers(excludeUserId = null) {
    const filter = isValidId(excludeUserId) ? { _id: { $ne: excludeUserId } } : {};
    const users = await User.find(filter).lean();
    return users.map((u) => sanitizeUser(u, this.onlineUsers));
  }

  async setUserStatus(userId, status) {
    if (!isValidId(userId)) return;
    const id = String(userId);
    if (status === 'online') {
      this.onlineUsers.add(id);
    } else if (status === 'offline') {
      this.onlineUsers.delete(id);
    }
    await User.findByIdAndUpdate(id, { status, lastSeen: new Date() });
  }

  // --- Conversations ---
  _formatConversation(conv, currentUserId, userMap) {
    const participants = (conv.participants || []).map((p) => toId(p));
    const otherId = participants.find((id) => id !== String(currentUserId)) || String(currentUserId);
    const unreadObj =
      conv.unreadCounts instanceof Map
        ? Object.fromEntries(conv.unreadCounts.entries())
        : { ...(conv.unreadCounts || {}) };
    return {
      ...conv,
      _id: toId(conv._id),
      participants,
      unreadCounts: unreadObj,
      participant: userMap.get(otherId) || null,
      unreadCount: unreadObj[String(currentUserId)] || 0,
    };
  }

  async getUserConversations(userId) {
    if (!isValidId(userId)) return [];
    const convs = await Conversation.find({ participants: userId }).sort({ updatedAt: -1 }).lean();
    const participantIds = [...new Set(convs.flatMap((c) => c.participants.map(toId)))];
    const users = await User.find({ _id: { $in: participantIds } }).lean();
    const userMap = new Map(users.map((u) => [toId(u._id), sanitizeUser(u, this.onlineUsers)]));

    return convs.map((conv) => this._formatConversation(conv, userId, userMap));
  }

  async getOrCreateConversation(userAId, userBId) {
    if (!isValidId(userAId) || !isValidId(userBId)) {
      throw new Error('Invalid user ID');
    }
    let conv = await Conversation.findOne({
      type: 'private',
      participants: { $all: [userAId, userBId], $size: 2 },
    }).lean();

    if (!conv) {
      const created = await Conversation.create({
        type: 'private',
        participants: [userAId, userBId],
        lastMessage: null,
        unreadCounts: { [String(userAId)]: 0, [String(userBId)]: 0 },
      });
      conv = created.toObject();
    }

    const otherUser = await this.getUserById(userBId);
    const userMap = new Map([[String(userBId), otherUser]]);
    return this._formatConversation(conv, userAId, userMap);
  }

  async getConversationById(convId) {
    if (!isValidId(convId)) return null;
    const conv = await Conversation.findById(convId).lean();
    if (!conv) return null;
    const unreadObj =
      conv.unreadCounts instanceof Map
        ? Object.fromEntries(conv.unreadCounts.entries())
        : { ...(conv.unreadCounts || {}) };
    return {
      ...conv,
      _id: toId(conv._id),
      participants: (conv.participants || []).map(toId),
      unreadCounts: unreadObj,
    };
  }

  // --- Groups & Members ---
  async getUserGroups(userId) {
    if (!isValidId(userId)) return [];
    const memberships = await GroupMember.find({ userId }).lean();
    if (!memberships.length) return [];

    const groupIds = memberships.map((m) => m.groupId);
    const [groups, rooms, allMembers] = await Promise.all([
      Group.find({ _id: { $in: groupIds } }).lean(),
      Room.find({ groupId: { $in: groupIds } }).lean(),
      GroupMember.find({ groupId: { $in: groupIds } }).lean(),
    ]);

    const groupMap = new Map(groups.map((g) => [toId(g._id), g]));
    return memberships
      .map((m) => {
        const gId = toId(m.groupId);
        const group = groupMap.get(gId);
        if (!group) return null;
        const groupRooms = rooms
          .filter((r) => toId(r.groupId) === gId)
          .map((r) => ({ ...r, _id: toId(r._id), groupId: toId(r.groupId), createdBy: toId(r.createdBy) }))
          .sort((a, b) => (a.name === 'general' ? -1 : a.name.localeCompare(b.name)));
        const membersCount = allMembers.filter((am) => toId(am.groupId) === gId).length;
        return {
          ...group,
          _id: gId,
          ownerId: toId(group.ownerId),
          role: m.role,
          rooms: groupRooms,
          membersCount,
        };
      })
      .filter(Boolean);
  }

  async getGroupById(groupId, userId = null) {
    if (!isValidId(groupId)) return null;
    const group = await Group.findById(groupId).lean();
    if (!group) return null;

    const [rooms, members] = await Promise.all([
      this.getGroupRooms(groupId),
      this.getGroupMembers(groupId),
    ]);
    const userMembership = isValidId(userId)
      ? members.find((m) => m.userId === String(userId))
      : null;

    return {
      ...group,
      _id: toId(group._id),
      ownerId: toId(group.ownerId),
      rooms,
      members,
      currentUserRole: userMembership ? userMembership.role : null,
      isMember: Boolean(userMembership),
    };
  }

  async createGroup(name, description, image, ownerId) {
    const group = await Group.create({
      name,
      description: description || '',
      image: image || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(name)}`,
      ownerId,
      settings: { allowMemberRoomCreation: true, allowMemberInvites: true },
    });

    await GroupMember.create({
      groupId: group._id,
      userId: ownerId,
      role: 'owner',
    });

    const generalRoom = await Room.create({
      groupId: group._id,
      name: 'general',
      description: 'General discussions for this group',
      visibility: 'public',
      createdBy: ownerId,
    });

    return {
      ...group.toObject(),
      _id: toId(group._id),
      ownerId: toId(group.ownerId),
      rooms: [
        {
          ...generalRoom.toObject(),
          _id: toId(generalRoom._id),
          groupId: toId(generalRoom.groupId),
          createdBy: toId(generalRoom.createdBy),
        },
      ],
      role: 'owner',
      membersCount: 1,
    };
  }

  async getGroupMembers(groupId) {
    if (!isValidId(groupId)) return [];
    const members = await GroupMember.find({ groupId }).lean();
    const userIds = members.map((m) => m.userId);
    const users = await User.find({ _id: { $in: userIds } }).lean();
    const userMap = new Map(users.map((u) => [toId(u._id), sanitizeUser(u, this.onlineUsers)]));

    return members
      .map((m) => {
        const uId = toId(m.userId);
        const user = userMap.get(uId);
        if (!user) return null;
        return {
          ...m,
          _id: toId(m._id),
          groupId: toId(m.groupId),
          userId: uId,
          user,
        };
      })
      .filter(Boolean);
  }

  async getGroupMembersCount(groupId) {
    if (!isValidId(groupId)) return 0;
    return GroupMember.countDocuments({ groupId });
  }

  async isGroupMember(groupId, userId) {
    if (!isValidId(groupId) || !isValidId(userId)) return false;
    const exists = await GroupMember.exists({ groupId, userId });
    return Boolean(exists);
  }

  async addGroupMember(groupId, userId, role = 'member') {
    const existing = await GroupMember.findOne({ groupId, userId }).lean();
    if (existing) {
      return {
        ...existing,
        _id: toId(existing._id),
        groupId: toId(existing.groupId),
        userId: toId(existing.userId),
      };
    }
    const created = await GroupMember.create({ groupId, userId, role });
    return {
      ...created.toObject(),
      _id: toId(created._id),
      groupId: toId(created.groupId),
      userId: toId(created.userId),
    };
  }

  async updateMemberRole(groupId, userId, newRole) {
    if (!isValidId(groupId) || !isValidId(userId)) return null;
    const updated = await GroupMember.findOneAndUpdate(
      { groupId, userId },
      { role: newRole },
      { new: true }
    ).lean();
    if (!updated) return null;
    return {
      ...updated,
      _id: toId(updated._id),
      groupId: toId(updated.groupId),
      userId: toId(updated.userId),
    };
  }

  async removeGroupMember(groupId, userId) {
    if (!isValidId(groupId) || !isValidId(userId)) return false;
    const res = await GroupMember.deleteOne({ groupId, userId });
    return res.deletedCount > 0;
  }

  // --- Rooms ---
  async getGroupRooms(groupId) {
    if (!isValidId(groupId)) return [];
    const rooms = await Room.find({ groupId }).lean();
    return rooms
      .map((r) => ({
        ...r,
        _id: toId(r._id),
        groupId: toId(r.groupId),
        createdBy: toId(r.createdBy),
      }))
      .sort((a, b) => (a.name === 'general' ? -1 : a.name.localeCompare(b.name)));
  }

  async getRoomById(roomId) {
    if (!isValidId(roomId)) return null;
    const room = await Room.findById(roomId).lean();
    if (!room) return null;
    return {
      ...room,
      _id: toId(room._id),
      groupId: toId(room.groupId),
      createdBy: toId(room.createdBy),
    };
  }

  async createRoom(groupId, name, description, visibility = 'public', createdBy) {
    const cleanName = name.toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-');
    const existing = await Room.findOne({ groupId, name: cleanName }).lean();
    if (existing) {
      throw new Error(`Room #${cleanName} already exists in this group.`);
    }
    const room = await Room.create({
      groupId,
      name: cleanName,
      description: description || '',
      visibility,
      createdBy,
    });
    return {
      ...room.toObject(),
      _id: toId(room._id),
      groupId: toId(room.groupId),
      createdBy: toId(room.createdBy),
    };
  }

  async deleteRoom(roomId) {
    if (!isValidId(roomId)) return false;
    const room = await Room.findById(roomId).lean();
    if (!room) return false;
    if (room.name === 'general') {
      throw new Error('Default #general room cannot be deleted.');
    }
    await Promise.all([Room.deleteOne({ _id: roomId }), Message.deleteMany({ roomId })]);
    return true;
  }

  // --- Messages & Threads ---
  async _formatMessages(msgDocs) {
    if (!msgDocs.length) return [];

    const userIds = new Set();
    const parentIds = new Set();
    for (const m of msgDocs) {
      if (m.senderId) userIds.add(toId(m.senderId));
      if (m.pinnedBy) userIds.add(toId(m.pinnedBy));
      if (m.parentMessageId) parentIds.add(toId(m.parentMessageId));
    }

    const parentDocs = parentIds.size
      ? await Message.find({ _id: { $in: [...parentIds] } }).lean()
      : [];
    for (const p of parentDocs) {
      if (p.senderId) userIds.add(toId(p.senderId));
    }

    const users = await User.find({ _id: { $in: [...userIds] } }).lean();
    const userMap = new Map(users.map((u) => [toId(u._id), sanitizeUser(u, this.onlineUsers)]));
    const parentMap = new Map(parentDocs.map((p) => [toId(p._id), p]));

    return msgDocs.map((m) => {
      const id = toId(m._id);
      const senderId = toId(m.senderId);
      const sender = userMap.get(senderId) || { _id: senderId, username: 'Unknown' };

      let parentMessage = null;
      if (m.parentMessageId) {
        const p = parentMap.get(toId(m.parentMessageId));
        if (p) {
          const pSender = userMap.get(toId(p.senderId));
          parentMessage = {
            _id: toId(p._id),
            content: p.isDeletedForEveryone ? 'This message was deleted' : p.content,
            sender: pSender ? { _id: pSender._id, username: pSender.username } : null,
          };
        }
      }

      const pinnedById = toId(m.pinnedBy);
      const pinnedUser = pinnedById ? userMap.get(pinnedById) : null;

      return {
        ...m,
        _id: id,
        conversationId: toId(m.conversationId),
        roomId: toId(m.roomId),
        senderId,
        sender,
        parentMessageId: toId(m.parentMessageId),
        parentMessage,
        pinnedBy: pinnedById
          ? { _id: pinnedById, username: pinnedUser ? pinnedUser.username : 'User' }
          : null,
        reactions: (m.reactions || []).map((r) => ({ ...r, userId: toId(r.userId) })),
        readBy: (m.readBy || []).map((r) => ({ ...r, userId: toId(r.userId) })),
        deletedFor: (m.deletedFor || []).map(toId),
        poll: m.poll
          ? {
              ...m.poll,
              options: (m.poll.options || []).map((o) => ({
                ...o,
                votes: (o.votes || []).map((v) => ({ ...v, userId: toId(v.userId) })),
              })),
            }
          : null,
        content: m.isDeletedForEveryone ? 'This message was deleted' : m.content,
      };
    });
  }

  async _formatMessage(msgDoc) {
    if (!msgDoc) return null;
    const [formatted] = await this._formatMessages([msgDoc]);
    return formatted;
  }

  async getMessages({ conversationId, roomId, parentMessageId = null, limit = 50, before = null, userId = null }) {
    const filter = {};
    if (conversationId) {
      if (!isValidId(conversationId)) return [];
      filter.conversationId = conversationId;
    }
    if (roomId) {
      if (!isValidId(roomId)) return [];
      filter.roomId = roomId;
    }
    if (parentMessageId !== undefined && parentMessageId !== null) {
      if (!isValidId(parentMessageId)) return [];
      filter.parentMessageId = parentMessageId;
    }
    if (before) {
      filter.createdAt = { $lt: new Date(before) };
    }
    if (isValidId(userId)) {
      filter.deletedFor = { $ne: userId };
    }

    const docs = await Message.find(filter)
      .sort({ createdAt: 1 })
      .limit(Number(limit) || 50)
      .lean();

    const formatted = await this._formatMessages(docs);
    const msgIds = docs.map((d) => d._id);
    const replyCounts = msgIds.length
      ? await Message.aggregate([
          { $match: { parentMessageId: { $in: msgIds } } },
          { $group: { _id: '$parentMessageId', count: { $sum: 1 } } },
        ])
      : [];
    const replyMap = new Map(replyCounts.map((r) => [toId(r._id), r.count]));

    return formatted.map((m) => ({
      ...m,
      replyCount: replyMap.get(m._id) || 0,
    }));
  }

  async getMessageById(messageId) {
    if (!isValidId(messageId)) return null;
    const msg = await Message.findById(messageId).lean();
    return this._formatMessage(msg);
  }

  async createMessage({ conversationId, roomId, senderId, content, parentMessageId = null, attachments = [], poll = null }) {
    const doc = await Message.create({
      conversationId: conversationId || null,
      roomId: roomId || null,
      senderId,
      content: content || '',
      parentMessageId: parentMessageId || null,
      attachments: attachments || [],
      poll: poll || null,
      readBy: [{ userId: senderId, readAt: new Date() }],
    });

    if (conversationId && isValidId(conversationId)) {
      const conv = await Conversation.findById(conversationId);
      if (conv) {
        conv.lastMessage = {
          content: content || '',
          senderId,
          createdAt: doc.createdAt,
        };
        conv.participants.forEach((pId) => {
          const pStr = toId(pId);
          if (pStr !== String(senderId)) {
            const current = conv.unreadCounts.get(pStr) || 0;
            conv.unreadCounts.set(pStr, current + 1);
          }
        });
        await conv.save();
      }
    }

    return this._formatMessage(doc.toObject());
  }

  async editMessage(messageId, userId, newContent) {
    if (!isValidId(messageId)) throw new Error('Message not found');
    const msg = await Message.findById(messageId);
    if (!msg) throw new Error('Message not found');
    if (toId(msg.senderId) !== String(userId)) throw new Error('Unauthorized to edit this message');
    if (msg.isDeletedForEveryone) throw new Error('Cannot edit deleted message');

    msg.content = newContent;
    msg.isEdited = true;
    msg.editedAt = new Date();
    await msg.save();

    return this._formatMessage(msg.toObject());
  }

  async deleteMessage(messageId, userId, deleteForEveryone = false) {
    if (!isValidId(messageId)) throw new Error('Message not found');
    const msg = await Message.findById(messageId);
    if (!msg) throw new Error('Message not found');

    if (deleteForEveryone) {
      if (toId(msg.senderId) !== String(userId)) {
        throw new Error('Only the sender can delete this message for everyone');
      }
      msg.isDeletedForEveryone = true;
      msg.content = 'This message was deleted';
      await msg.save();
      return { messageId, deletedForEveryone: true, message: await this._formatMessage(msg.toObject()) };
    }

    if (!msg.deletedFor.some((id) => toId(id) === String(userId))) {
      msg.deletedFor.push(userId);
      await msg.save();
    }
    return { messageId, deletedForEveryone: false, userId };
  }

  async toggleReaction(messageId, userId, emoji) {
    if (!isValidId(messageId)) throw new Error('Message not found');
    const msg = await Message.findById(messageId);
    if (!msg) throw new Error('Message not found');
    if (msg.isDeletedForEveryone) throw new Error('Cannot react to deleted message');

    const user = await this.getUserById(userId);
    const existingIdx = msg.reactions.findIndex(
      (r) => toId(r.userId) === String(userId) && r.emoji === emoji
    );

    if (existingIdx > -1) {
      msg.reactions.splice(existingIdx, 1);
    } else {
      msg.reactions.push({
        emoji,
        userId,
        username: user ? user.username : 'User',
      });
    }

    await msg.save();
    return this._formatMessage(msg.toObject());
  }

  async togglePinMessage(messageId, userId) {
    if (!isValidId(messageId)) throw new Error('Message not found');
    const msg = await Message.findById(messageId);
    if (!msg) throw new Error('Message not found');
    if (msg.isDeletedForEveryone) throw new Error('Cannot pin a deleted message');

    msg.isPinned = !msg.isPinned;
    msg.pinnedBy = msg.isPinned ? userId : null;
    msg.pinnedAt = msg.isPinned ? new Date() : null;
    await msg.save();

    return this._formatMessage(msg.toObject());
  }

  async getPinnedMessages({ conversationId, roomId, userId }) {
    const all = await this.getMessages({ conversationId, roomId, limit: 100, userId });
    return all.filter((m) => m.isPinned && !m.isDeletedForEveryone);
  }

  async createPoll({ conversationId, roomId, senderId, question, options, isMultipleChoice = false, isAnonymous = false }) {
    if (!question || !question.trim()) {
      throw new Error('Poll question cannot be empty');
    }
    const cleanOptions = (options || [])
      .map((o) => (typeof o === 'string' ? o.trim() : (o.text || '').trim()))
      .filter(Boolean);

    if (cleanOptions.length < 2) {
      throw new Error('A poll must have at least 2 options');
    }

    const poll = {
      question: question.trim(),
      options: cleanOptions.map((optText, idx) => ({
        id: `opt_${idx + 1}_${crypto.randomBytes(2).toString('hex')}`,
        text: optText,
        votes: [],
      })),
      isMultipleChoice: Boolean(isMultipleChoice),
      isAnonymous: Boolean(isAnonymous),
      isClosed: false,
      closedAt: null,
      totalVotes: 0,
    };

    return this.createMessage({
      conversationId,
      roomId,
      senderId,
      content: `📊 Poll: ${question.trim()}`,
      poll,
    });
  }

  async votePoll(messageId, userId, optionId) {
    if (!isValidId(messageId)) throw new Error('Message not found');
    const msg = await Message.findById(messageId);
    if (!msg) throw new Error('Message not found');
    if (!msg.poll) throw new Error('Message does not contain a poll');
    if (msg.poll.isClosed) throw new Error('This poll is closed');

    const user = await this.getUserById(userId);
    const username = user ? user.username : 'User';

    const targetOpt = msg.poll.options.find((o) => o.id === optionId);
    if (!targetOpt) throw new Error('Invalid poll option');

    const alreadyVotedIdx = targetOpt.votes.findIndex((v) => toId(v.userId) === String(userId));

    if (msg.poll.isMultipleChoice) {
      if (alreadyVotedIdx >= 0) {
        targetOpt.votes.splice(alreadyVotedIdx, 1);
      } else {
        targetOpt.votes.push({ userId, username });
      }
    } else {
      let wasSelected = false;
      msg.poll.options.forEach((opt) => {
        const idx = opt.votes.findIndex((v) => toId(v.userId) === String(userId));
        if (idx >= 0) {
          if (opt.id === optionId) wasSelected = true;
          opt.votes.splice(idx, 1);
        }
      });
      if (!wasSelected) {
        targetOpt.votes.push({ userId, username });
      }
    }

    const uniqueVoters = new Set();
    msg.poll.options.forEach((opt) => {
      opt.votes.forEach((v) => uniqueVoters.add(toId(v.userId)));
    });
    msg.poll.totalVotes = uniqueVoters.size;
    msg.markModified('poll');
    await msg.save();

    return this._formatMessage(msg.toObject());
  }

  async closePoll(messageId, userId) {
    if (!isValidId(messageId)) throw new Error('Message not found');
    const msg = await Message.findById(messageId);
    if (!msg) throw new Error('Message not found');
    if (!msg.poll) throw new Error('Message does not contain a poll');
    if (toId(msg.senderId) !== String(userId)) {
      throw new Error('Only the poll creator can close this poll');
    }

    msg.poll.isClosed = true;
    msg.poll.closedAt = new Date();
    msg.markModified('poll');
    await msg.save();

    return this._formatMessage(msg.toObject());
  }

  async markConversationRead(conversationId, userId) {
    if (!isValidId(conversationId) || !isValidId(userId)) return;
    const conv = await Conversation.findById(conversationId);
    if (conv) {
      conv.unreadCounts.set(String(userId), 0);
      await conv.save();
    }
    await Message.updateMany(
      {
        conversationId,
        senderId: { $ne: userId },
        'readBy.userId': { $ne: userId },
      },
      { $push: { readBy: { userId, readAt: new Date() } } }
    );
  }

  // --- Notifications ---
  async getUserNotifications(userId) {
    if (!isValidId(userId)) return [];
    const docs = await Notification.find({ recipientId: userId }).sort({ createdAt: -1 }).lean();
    return docs.map((n) => ({
      ...n,
      _id: toId(n._id),
      recipientId: toId(n.recipientId),
      senderId: toId(n.senderId),
    }));
  }

  async createNotification({ recipientId, senderId, type, title, message, link }) {
    const doc = await Notification.create({
      recipientId,
      senderId,
      type,
      title,
      message,
      link: link || '',
    });
    return {
      ...doc.toObject(),
      _id: toId(doc._id),
      recipientId: toId(doc.recipientId),
      senderId: toId(doc.senderId),
    };
  }

  async markNotificationAsRead(notifId, userId) {
    if (!isValidId(notifId) || !isValidId(userId)) return null;
    const updated = await Notification.findOneAndUpdate(
      { _id: notifId, recipientId: userId },
      { isRead: true },
      { new: true }
    ).lean();
    if (!updated) return null;
    return {
      ...updated,
      _id: toId(updated._id),
      recipientId: toId(updated.recipientId),
      senderId: toId(updated.senderId),
    };
  }

  async markAllNotificationsRead(userId) {
    if (!isValidId(userId)) return false;
    await Notification.updateMany({ recipientId: userId }, { isRead: true });
    return true;
  }

  // --- Global Search ---
  async searchAll(query, userId) {
    const q = (query || '').trim();
    if (!q) return { users: [], groups: [], rooms: [], messages: [] };
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

    const [matchingUsers, matchingGroups, matchingRooms, rawMessages, userGroups, userConvs] =
      await Promise.all([
        this.searchUsers(q, userId),
        Group.find({ $or: [{ name: regex }, { description: regex }] }).limit(5).lean(),
        Room.find({ $or: [{ name: regex }, { description: regex }] }).limit(5).lean(),
        Message.find({ isDeletedForEveryone: false, content: regex }).limit(25).lean(),
        this.getUserGroups(userId),
        Conversation.find({ participants: userId }).lean(),
      ]);

    const memberGroupIds = new Set(userGroups.map((g) => g._id));
    const userConvIds = new Set(userConvs.map((c) => toId(c._id)));

    const roomIds = rawMessages.map((m) => m.roomId).filter(Boolean);
    const msgRooms = roomIds.length ? await Room.find({ _id: { $in: roomIds } }).lean() : [];
    const msgRoomMap = new Map(msgRooms.map((r) => [toId(r._id), r]));

    const accessibleMsgs = [];
    for (const m of rawMessages) {
      if (m.roomId) {
        const room = msgRoomMap.get(toId(m.roomId));
        if (room && memberGroupIds.has(toId(room.groupId))) {
          accessibleMsgs.push({ doc: m, contextName: `#${room.name}` });
        }
      } else if (m.conversationId && userConvIds.has(toId(m.conversationId))) {
        accessibleMsgs.push({ doc: m, contextName: 'Personal Chat' });
      }
      if (accessibleMsgs.length >= 10) break;
    }

    const formattedMsgs = await this._formatMessages(accessibleMsgs.map((x) => x.doc));
    const roomGroupIds = [...new Set(matchingRooms.map((r) => r.groupId))];
    const roomGroups = roomGroupIds.length ? await Group.find({ _id: { $in: roomGroupIds } }).lean() : [];
    const roomGroupMap = new Map(roomGroups.map((g) => [toId(g._id), g.name]));

    return {
      users: matchingUsers.slice(0, 5),
      groups: matchingGroups.map((g) => ({ ...g, _id: toId(g._id), ownerId: toId(g.ownerId) })),
      rooms: matchingRooms.map((r) => ({
        ...r,
        _id: toId(r._id),
        groupId: toId(r.groupId),
        groupName: roomGroupMap.get(toId(r.groupId)) || '',
      })),
      messages: formattedMsgs.map((m, idx) => ({
        ...m,
        contextName: accessibleMsgs[idx].contextName,
      })),
    };
  }
}

export const mongoStore = new MongoStore();
