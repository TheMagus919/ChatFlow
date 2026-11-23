import { Request, Response } from 'express';
import pool from '../config/database';
import * as conversationService from '../services/conversationService';
import { getConversationUsage } from '../services/conversationLimitService';

export const getConversations = async (
  req: Request,
  res: Response
) => {

  try {

    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        error: 'Unauthorized'
      });
    }

    const conversations =
      await conversationService.getConversations(
        userId
      );

    return res.json(conversations);

  } catch (error) {

    console.error(
      'Error fetching conversations:',
      error
    );

    return res.status(500).json({
      error: 'Error fetching conversations'
    });
  }
};


export const getConversationById = async (
  req: Request,
  res: Response
) => {

  try {

    const conversationId =
      Number(req.params.id);

    const userId =
      req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        error: 'Unauthorized'
      });
    }

    if (
      !Number.isInteger(conversationId) ||
      conversationId <= 0
    ) {
      return res.status(400).json({
        error: 'Invalid conversation ID'
      });
    }

    const conversation =
      await conversationService.getConversationById(
        conversationId,
        userId
      );

    if (!conversation) {
      return res.status(404).json({
        error: 'Conversation not found'
      });
    }

    return res.json(conversation);

  } catch (error) {

    console.error(
      'Error fetching conversation:',
      error
    );

    return res.status(500).json({
      error: 'Error fetching conversation'
    });
  }
};


export const createConversation = async (
  req: Request,
  res: Response
) => {

  try {

    const {
      customerId
    } = req.body;

    const userId =
      req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        error: 'Unauthorized'
      });
    }

    if (
      !customerId ||
      !Number.isInteger(Number(customerId)) ||
      Number(customerId) <= 0
    ) {
      return res.status(400).json({
        error: 'customerId inválido'
      });
    }

    const conversation =
      await conversationService.createConversation({
        customerId: Number(customerId),
        userId
      });

    return res.status(201).json(
      conversation
    );

  } catch (error) {

      if (
        error instanceof Error &&
        error.message === 'CUSTOMER_NOT_FOUND'
      ) {
        return res.status(404).json({
          code: 'CUSTOMER_NOT_FOUND',
          error: 'Customer not found'
        });
      }

      if (
        error instanceof Error &&
        error.message === 'CONVERSATION_LIMIT_REACHED'
      ) {
        return res.status(403).json({
          code: 'CONVERSATION_LIMIT_REACHED',
          error: 'Alcanzaste el límite de conversaciones de tu plan.'
        });
      }

      console.error('Error creating conversation:', error);

      return res.status(500).json({
        error: 'Internal server error'
      });
    }
  
};

export const getConversationUsageController = async (
  req: Request,
  res: Response
) => {

  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        error: 'Unauthorized'
      });
    }

    const usage = await getConversationUsage(userId);

    return res.status(200).json({
      success: true,
      usage
    });

  } catch (error) {

    if (
      error instanceof Error &&
      error.message === 'USER_NOT_FOUND'
    ) {
      return res.status(404).json({
        error: 'User not found'
      });
    }

    console.error('Error fetching conversation usage:', error);

    return res.status(500).json({
      error: 'Could not fetch conversation usage'
    });
  }
};
