import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const uploadDirectory = path.join(
  process.cwd(),
  'uploads',
  'messages'
);

if (!fs.existsSync(uploadDirectory)) {
  fs.mkdirSync(uploadDirectory, { recursive: true });
}

const allowedTypes: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.ms-excel': ['.xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'text/plain': ['.txt']
};

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, uploadDirectory);
  },

  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${Date.now()}-${randomUUID()}${extension}`;

    callback(null, uniqueName);
  }
});

const fileFilter: multer.Options['fileFilter'] = (
  _req,
  file,
  callback
) => {
  const extension = path.extname(file.originalname).toLowerCase();
  const validExtensions = allowedTypes[file.mimetype];

  if (!validExtensions || !validExtensions.includes(extension)) {
    return callback(
      new Error('FILE_TYPE_NOT_ALLOWED')
    );
  }

  callback(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 5
  }
});

export const uploadMessageFiles = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  upload.array('files', 5)(req, res, (error: any) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({
          error: 'Cada archivo puede pesar como máximo 10 MB.'
        });
        return;
      }

      if (error.code === 'LIMIT_FILE_COUNT') {
        res.status(400).json({
          error: 'Podés adjuntar hasta 5 archivos por mensaje.'
        });
        return;
      }

      res.status(400).json({
        error: 'No se pudieron procesar los archivos.'
      });
      return;
    }

    if (error.message === 'FILE_TYPE_NOT_ALLOWED') {
      res.status(400).json({
        error: 'El tipo de archivo no está permitido.'
      });
      return;
    }

    next(error);
  });
};