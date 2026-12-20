import { body } from 'express-validator';
import validate from '../middleware/validate.middleware.js';

export const recordCreditPaymentValidation = [
  body('amount').isFloat({ gt: 0 }).withMessage('Amount must be greater than zero'),
  validate
];

export const recordSupplierPaymentValidation = [
  body('amount').isFloat({ gt: 0 }).withMessage('Amount must be greater than zero'),
  validate
];
