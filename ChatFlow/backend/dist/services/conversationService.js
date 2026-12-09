"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createConversation = exports.getConversationById = exports.getConversations = void 0;
const database_1 = __importDefault(require("../config/database"));
const conversationLimitService_1 = require("./conversationLimitService");
const conversationSelect = `
  SELECT
    c.id,
    c.customer_id,
    c.users_id,
    c.last_message,
    c.last_message_at,

    customer.id AS customerIdData,
    customer.name,
    customer.phone,
    customer.avatar,

    cu.status

  FROM conversations c

  INNER JOIN customers customer
    ON customer.id = c.customer_id

  INNER JOIN customer_users cu
    ON cu.customer_id = c.customer_id
    AND cu.user_id = c.users_id
`;
const mapConversation = (row) => ({
    id: row.id,
    customerId: row.customer_id,
    userId: row.users_id,
    user_id: row.users_id,
    status: row.status,
    last_message: row.last_message,
    last_message_at: row.last_message_at,
    customer: {
        id: row.customerIdData,
        name: row.name,
        phone: row.phone,
        status: row.status,
        avatar: row.avatar
    }
});
const getConversations = async (userId) => {
    const [rows] = await database_1.default.query(`
    ${conversationSelect}
    WHERE c.users_id = ?
    ORDER BY c.last_message_at DESC, c.id DESC
    `, [userId]);
    return rows.map(mapConversation);
};
exports.getConversations = getConversations;
const getConversationById = async (conversationId, userId) => {
    const [rows] = await database_1.default.query(`
    ${conversationSelect}
    WHERE c.id = ?
      AND c.users_id = ?
    LIMIT 1
    `, [conversationId, userId]);
    return rows.length ? mapConversation(rows[0]) : null;
};
exports.getConversationById = getConversationById;
const createConversation = async ({ customerId, userId }) => {
    const connection = await database_1.default.getConnection();
    try {
        await connection.beginTransaction();
        const [customerRows] = await connection.query(`
      SELECT c.id
      FROM customers c
      INNER JOIN customer_users cu
        ON cu.customer_id = c.id
      WHERE c.id = ?
        AND cu.user_id = ?
      LIMIT 1
      `, [customerId, userId]);
        if (!customerRows.length) {
            throw new Error('CUSTOMER_NOT_FOUND');
        }
        const [existingRows] = await connection.query(`
      ${conversationSelect}
      WHERE c.customer_id = ?
        AND c.users_id = ?
      LIMIT 1
      `, [customerId, userId]);
        if (existingRows.length) {
            await connection.commit();
            return mapConversation(existingRows[0]);
        }
        const usage = await (0, conversationLimitService_1.checkConversationLimit)(connection, userId);
        if (usage.reached) {
            throw new Error('CONVERSATION_LIMIT_REACHED');
        }
        const [result] = await connection.query(`
      INSERT INTO conversations (customer_id, users_id)
      VALUES (?, ?)
      `, [customerId, userId]);
        const [newRows] = await connection.query(`
      ${conversationSelect}
      WHERE c.id = ?
        AND c.users_id = ?
      LIMIT 1
      `, [result.insertId, userId]);
        if (!newRows.length) {
            throw new Error('CONVERSATION_CREATE_FAILED');
        }
        await connection.commit();
        return mapConversation(newRows[0]);
    }
    catch (error) {
        await connection.rollback();
        throw error;
    }
    finally {
        connection.release();
    }
};
exports.createConversation = createConversation;
