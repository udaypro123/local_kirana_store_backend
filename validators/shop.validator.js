import { body } from 'express-validator';
import validate from '../middleware/validate.middleware.js';

export const updateShopLocationValidation = [
  body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Valid latitude is required'),
  body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Valid longitude is required'),
  validate
];
