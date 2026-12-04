import { Request, Response } from 'express';
import * as attachmentService from '../services/messageAttachmentsService';
import fs from 'fs/promises';

const removeUploadedFiles = async (
  files: Express.Multer.File[]
): Promise<void> => {
  await Promise.allSettled(
    files.map(file => fs.unlink(file.path))
  );
};

export const sendMessageWithAttachments = async (
  req: Request,
  res: Response
) => {

  const files = (req.files as Express.Multer.File[]) || [];

  try {
    const userId = req.user?.userId;

    if (!userId) {
      await removeUploadedFiles(files);

      return res.status(401).json({
        error: 'Unauthorized'
      });
    }

    const content =
      typeof req.body.content === 'string'
        ? req.body.content
        : '';

    const customerId = Number(req.body.customerId);
    const conversationId = Number(req.body.conversationId);

    if (
      !Number.isInteger(customerId) ||
      customerId <= 0 ||
      !Number.isInteger(conversationId) ||
      conversationId <= 0
    ) {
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

    const message =
      await attachmentService.createMessageWithAttachments({
        content,
        customerId,
        conversationId,
        userId,
        files
      });

    return res.status(201).json(message);

  } catch (error) {

    await removeUploadedFiles(files);

    console.error(
      'Error sending message with attachments:',
      error
    );

    if (
      error instanceof Error &&
      error.message === 'CONVERSATION_NOT_FOUND'
    ) {
      return res.status(404).json({
        error: 'Conversation not found'
      });
    }

    return res.status(500).json({
      error: 'Error sending message with attachments'
    });
  }
};

export const downloadMessageAttachment = async (
  req: Request,
  res: Response
) => {

  try {
    const userId = req.user?.userId;
    const attachmentId = Number(req.params.attachmentId);

    if (!userId) {
      return res.status(401).json({
        error: 'Unauthorized'
      });
    }

    if (
      !Number.isInteger(attachmentId) ||
      attachmentId <= 0
    ) {
      return res.status(400).json({
        error: 'Invalid attachment ID'
      });
    }

    const attachment =
      await attachmentService.getAttachmentForDownload(
        attachmentId,
        userId
      );

    await fs.access(attachment.filePath);

    return res.download(
      attachment.filePath,
      attachment.original_name
    );

  } catch (error) {

    if (
      error instanceof Error &&
      error.message === 'ATTACHMENT_NOT_FOUND'
    ) {
      return res.status(404).json({
        error: 'Attachment not found'
      });
    }

    console.error(
      'Error downloading attachment:',
      error
    );

    return res.status(404).json({
      error: 'File not found'
    });
  }
};