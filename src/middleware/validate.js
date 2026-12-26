import { httpError } from '../utils/httpError.js';

// validate(zodSchema) checks req.body and gives a clean error message
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) throw httpError(400, result.error.issues[0].message);
  req.body = result.data;
  next();
};

// validateQuery(zodSchema) checks ?a=1&b=2. The clean values are on req.validQuery
// (req.query itself is read-only in Express 5).
export const validateQuery = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.query);
  if (!result.success) throw httpError(400, result.error.issues[0].message);
  req.validQuery = result.data;
  next();
};