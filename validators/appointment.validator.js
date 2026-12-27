import { query } from 'express-validator';
import validate from '../middleware/validate.middleware.js';

export const nearbyDistanceValidation = [
  query('distanceKm')
    .optional()
    .isIn(['1', '2', '3', '4', '5', '10', 'all'])
    .withMessage('Distance must be 1, 2, 3, 4, 5, 10 km, or all'),
  validate
];
