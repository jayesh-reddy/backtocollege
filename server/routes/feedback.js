import express from 'express';
import { addFeedback, getFeedbackForMemory, getMemoryById, incrementReaction } from '../db/index.js';

const router = express.Router();

router.get('/:id/feedback', async (req, res, next) => {
  try {
    const memory = await getMemoryById(req.params.id);
    if (!memory) return res.status(404).json({ error: 'Memory not found' });
    const comments = await getFeedbackForMemory(memory.id);
    res.json({
      memoryId: memory.id,
      reactions: memory.reactions,
      comments,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/feedback', async (req, res, next) => {
  try {
    const memory = await getMemoryById(req.params.id);
    if (!memory) return res.status(404).json({ error: 'Memory not found' });

    const comment = String(req.body?.comment || '').trim();
    const authorName = String(req.body?.authorName || '').trim();
    if (!comment) {
      return res.status(400).json({ error: 'Comment text cannot be empty.' });
    }
    if (comment.length > 1000) {
      return res.status(400).json({ error: 'Comment must be 1000 characters or fewer.' });
    }

    const entry = await addFeedback({
      memoryId: memory.id,
      authorName,
      comment,
    });

    res.status(201).json({ feedback: entry });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/react', async (req, res, next) => {
  try {
    const memory = await getMemoryById(req.params.id);
    if (!memory) return res.status(404).json({ error: 'Memory not found' });

    const reactionType = String(req.body?.reactionType || '');
    if (!['heart', 'laugh', 'nostalgic'].includes(reactionType)) {
      return res.status(400).json({ error: 'Invalid reactionType. Expected heart, laugh, or nostalgic.' });
    }

    const reactions = await incrementReaction({ memoryId: memory.id, reactionType });
    res.json({ memoryId: memory.id, reactions });
  } catch (err) {
    next(err);
  }
});

export default router;
