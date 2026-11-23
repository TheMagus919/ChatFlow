import { Router } from 'express';
import {getConversations, getConversationById, createConversation, getConversationUsageController} from '../controllers/conversationController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// Uso y límite del plan.
router.get('/usage', authenticateToken, getConversationUsageController);
// Listado de conversaciones.
router.get('/', authenticateToken, getConversations);
// Crear conversación.
router.post('/', authenticateToken, createConversation);
// Obtener una conversación específica.
router.get('/:id', authenticateToken, getConversationById);

export default router;