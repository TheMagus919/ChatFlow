"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.downloadMessageAttachment = exports.sendMessageWithAttachments = void 0;
const attachmentService = __importStar(require("../services/messageAttachmentsService"));
const promises_1 = __importDefault(require("fs/promises"));
const removeUploadedFiles = async (files) => {
    await Promise.allSettled(files.map(file => promises_1.default.unlink(file.path)));
};
const sendMessageWithAttachments = async (req, res) => {
    const files = req.files || [];
    try {
        const userId = req.user?.userId;
        if (!userId) {
            await removeUploadedFiles(files);
            return res.status(401).json({
                error: 'Unauthorized'
            });
        }
        const content = typeof req.body.content === 'string'
            ? req.body.content
            : '';
        const customerId = Number(req.body.customerId);
        const conversationId = Number(req.body.conversationId);
        if (!Number.isInteger(customerId) ||
            customerId <= 0 ||
            !Number.isInteger(conversationId) ||
            conversationId <= 0) {
            await removeUploadedFiles(files);
            return res.status(400).json({
                error: 'customerId y conversationId son requeridos'
            });
        }
        if (!content.trim() && files.length === 0) {
            await removeUploadedFiles(files);
            return res.status(400).json({
                error: 'El mensaje debe contener texto o al menos un archivo.'
            });
        }
        const message = await attachmentService.createMessageWithAttachments({
            content,
            customerId,
            conversationId,
            userId,
            files
        });
        return res.status(201).json(message);
    }
    catch (error) {
        await removeUploadedFiles(files);
        console.error('Error sending message with attachments:', error);
        if (error instanceof Error &&
            error.message === 'CONVERSATION_NOT_FOUND') {
            return res.status(404).json({
                error: 'Conversation not found'
            });
        }
        return res.status(500).json({
            error: 'Error sending message with attachments'
        });
    }
};
exports.sendMessageWithAttachments = sendMessageWithAttachments;
const downloadMessageAttachment = async (req, res) => {
    try {
        const userId = req.user?.userId;
        const attachmentId = Number(req.params.attachmentId);
        if (!userId) {
            return res.status(401).json({
                error: 'Unauthorized'
            });
        }
        if (!Number.isInteger(attachmentId) ||
            attachmentId <= 0) {
            return res.status(400).json({
                error: 'Invalid attachment ID'
            });
        }
        const attachment = await attachmentService.getAttachmentForDownload(attachmentId, userId);
        await promises_1.default.access(attachment.filePath);
        return res.download(attachment.filePath, attachment.original_name);
    }
    catch (error) {
        if (error instanceof Error &&
            error.message === 'ATTACHMENT_NOT_FOUND') {
            return res.status(404).json({
                error: 'Attachment not found'
            });
        }
        console.error('Error downloading attachment:', error);
        return res.status(404).json({
            error: 'File not found'
        });
    }
};
exports.downloadMessageAttachment = downloadMessageAttachment;
