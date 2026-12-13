/**
 * Validates part of the request against a Zod schema.
 *
 * Usage: router.post('/', validate(createSchema), controller)
 *        router.get('/', validate(listSchema, 'query'), controller)
 *
 * On success the *parsed* value (with defaults applied and types coerced)
 * is stored in req.validated[source], so controllers never touch raw input.
 * On failure Zod throws a ZodError, which the error handler turns into a 400.
 */
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const parsed = schema.parse(req[source] ?? {});
    req.validated = { ...req.validated, [source]: parsed };
    next();
  };
}
