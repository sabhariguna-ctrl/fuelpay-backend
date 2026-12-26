import { env } from '../config/env.js';

export const notFound = (req, res) => {
  res.status(404).json({ error: `Not found: ${req.method} ${req.originalUrl}` });
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (err.name === 'MulterError') {
    const error = err.code === 'LIMIT_FILE_SIZE' ? 'File is larger than 10 MB' : 'File upload failed';
    return res.status(400).json({ error });
  }
  if (err.name === 'CastError') return res.status(400).json({ error: 'Invalid id' });

  const status = err.status || 500;
  if (status >= 500) console.error(err);
  // Never show internal error details to users in production
  const message = status >= 500 && env.nodeEnv === 'production' ? 'Server error' : err.message || 'Server error';
  res.status(status).json({ error: message });
};