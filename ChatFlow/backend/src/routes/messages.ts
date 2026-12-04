import { Router } from 'express';
import {sendMessage, getMessagesByConversation, markDelivered, simulateIncoming } from '../controllers/messagesController';
import { sendMessageWithAttachments, downloadMessageAttachment } from '../controllers/messageAttachmentsController';
import { uploadMessageFiles } from '../middleware/upload';
import { authenticateToken } from '../middleware/auth';
const router = Router();

router.post('/', authenticateToken, sendMessage);
router.get('/conversation/:conversationId', authenticateToken, getMessagesByConversation);
router.patch('/delivered', authenticateToken, markDelivered);
router.post('/simulate', simulateIncoming);
// Mensajes con archivos adjuntos.
router.post('/attachments', authenticateToken, uploadMessageFiles, sendMessageWithAttachments);
// Descargar un archivo comprobando la propiedad de la conversación.
router.get('/attachments/:attachmentId', authenticateToken, downloadMessageAttachment);
export default router;