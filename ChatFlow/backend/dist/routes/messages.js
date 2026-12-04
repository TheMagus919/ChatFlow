"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const messagesController_1 = require("../controllers/messagesController");
const messageAttachmentsController_1 = require("../controllers/messageAttachmentsController");
const upload_1 = require("../middleware/upload");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
router.post('/', auth_1.authenticateToken, messagesController_1.sendMessage);
router.get('/conversation/:conversationId', auth_1.authenticateToken, messagesController_1.getMessagesByConversation);
router.patch('/delivered', auth_1.authenticateToken, messagesController_1.markDelivered);
router.post('/simulate', messagesController_1.simulateIncoming);
// Mensajes con archivos adjuntos.
router.post('/attachments', auth_1.authenticateToken, upload_1.uploadMessageFiles, messageAttachmentsController_1.sendMessageWithAttachments);
// Descargar un archivo comprobando la propiedad de la conversación.
router.get('/attachments/:attachmentId', auth_1.authenticateToken, messageAttachmentsController_1.downloadMessageAttachment);
exports.default = router;
