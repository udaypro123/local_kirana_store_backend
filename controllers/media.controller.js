import asyncHandler from '../utils/asyncHandler.js';
import * as mediaDbc from '../dbc/media.dbc.js';

export const uploadMedia = asyncHandler(async (req, res) => {
  const media = await mediaDbc.uploadMedia(req.user, req.file, req.body.category);
  return res.status(201).json({
    success: true,
    message: 'File uploaded',
    data: media
  });
});

export const getMedia = asyncHandler(async (req, res) => {
  const media = await mediaDbc.listMedia(req.user, req.query);
  return res.json({ success: true, data: media });
});

export const deleteMedia = asyncHandler(async (req, res) => {
  await mediaDbc.deleteMedia(req.user, req.params.id);
  return res.json({ success: true, message: 'Media deleted' });
});
