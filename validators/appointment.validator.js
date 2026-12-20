import { query } from 'express-validator';
import validate from '../middleware/validate.middleware.js';

export const nearbyDistanceValidation = [
  query('distanceKm')
    .optional()
    .isIn(['1', '2', '3', '4', '5', '10'])
    .withMessage('Distance must be one of 1, 2, 3, 4, 5, or 10 km'),
  validate
];
