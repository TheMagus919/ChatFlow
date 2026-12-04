"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAttachmentForDownload = exports.createMessageWithAttachments = void 0;
const database_1 = __importDefault(require("../config/database"));
const socket_1 = require("../socket");
const path_1 = __importDefault(require("path"));
const createMessageWithAttachments = async ({ content, customerId, conversationId, userId, files }) => {
    const connection = await database_1.default.getConnection();
    try {
        await connection.beginTransaction();
        const [conversations] = await connection.query(`
      SELECT c.id
      FROM conversations c
      INNER JOIN customers cu
        ON cu.id = c.customer_id
      WHERE c.id = ?
        AND c.users_id = ?
        AND c.customer_id = ?
        AND cu.user_id = ?
      LIMIT 1
      `, [
            conversationId,
            userId,
            customerId,
            userId
        ]);
        if (!conversations.length) {
            throw new Error('CONVERSATION_NOT_FOUND');
        }
        const messageContent = content.trim();
        const lastMessage = messageContent ||
            (files.length === 1
                ? '📎 Archivo adjunto'
                : `📎 ${files.length} archivos adjuntos`);
        const [messageResult] = await connection.query(`
      INSERT INTO messages
      (
        content,
        customer_id,
        conversation_id,
        direction
      )
      VALUES (?, ?, ?, 'outgoing')
      `, [
            messageContent,
            customerId,
            conversationId
        ]);
        const messageId = Number(messageResult.insertId);
        const attachments = [];
        for (const file of files) {
            const [attachmentResult] = await connection.query(`
        INSERT INTO message_attachments
        (
          message_id,
          original_name,
          stored_name,
          mime_type,
          size_bytes
        )
        VALUES (?, ?, ?, ?, ?)
        `, [
                messageId,
                file.originalname,
                file.filename,
                file.mimetype,
                file.size
            ]);
            attachments.push({
                id: Number(attachmentResult.insertId),
                messageId,
                originalName: file.originalname,
                mimeType: file.mimetype,
                sizeBytes: file.size,
                downloadUrl: `/api/messages/attachments/${attachmentResult.insertId}`
            });
        }
        await connection.query(`
      UPDATE conversations
      SET
        last_message = ?,
        last_message_at = NOW()
      WHERE id = ?
        AND users_id = ?
      `, [
            lastMessage,
            conversationId,
            userId
        ]);
        await connection.commit();
        const message = {
            id: messageId,
            content: messageContent,
            customerId,
            conversationId,
            direction: 'outgoing',
            status: 'sent',
            created_at: new Date(),
            attachments
        };
        (0, socket_1.getIO)()
            .to(`conversation_${conversationId}`)
            .emit('new_message', message);
        return message;
    }
    catch (error) {
        await connection.rollback();
        throw error;
    }
    finally {
        connection.release();
    }
};
exports.createMessageWithAttachments = createMessageWithAttachments;
const getAttachmentForDownload = async (attachmentId, userId) => {
    const [rows] = await database_1.default.query(`
    SELECT
      a.id,
      a.original_name,
      a.stored_name,
      a.mime_type,
      a.size_bytes
    FROM message_attachments a
    INNER JOIN messages m
      ON m.id = a.message_id
    INNER JOIN conversations c
      ON c.id = m.conversation_id
    WHERE a.id = ?
      AND c.users_id = ?
    LIMIT 1
    `, [
        attachmentId,
        userId
    ]);
    if (!rows.length) {
        throw new Error('ATTACHMENT_NOT_FOUND');
    }
    const attachment = rows[0];
    return {
        ...attachment,
        filePath: path_1.default.join(process.cwd(), 'uploads', 'messages', attachment.stored_name)
    };
};
exports.getAttachmentForDownload = getAttachmentForDownload;
