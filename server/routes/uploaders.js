import express from 'express';
import { getUploaderShowcaseByRegNo, listUploadersShowcase } from '../db/index.js';

const router = express.Router();

router.get('/showcase', async (req, res, next) => {
  try {
    const uploaders = await listUploadersShowcase({
      registerNumber: req.query.registerNumber,
      search: req.query.search,
      mediaType: req.query.mediaType,
      batch: req.query.batch,
      eventTag: req.query.eventTag,
    });
    res.json({
      uploaders,
      totalUploaders: uploaders.length,
      totalMemories: uploaders.reduce((sum, u) => sum + u.memories.length, 0),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:registerNumber', async (req, res, next) => {
  try {
    const uploader = await getUploaderShowcaseByRegNo(req.params.registerNumber);
    if (!uploader) {
      return res.status(404).json({
        error: `No memories found for Register Number "${String(req.params.registerNumber).toUpperCase()}".`,
      });
    }
    res.json({ uploader });
  } catch (err) {
    next(err);
  }
});

export default router;
