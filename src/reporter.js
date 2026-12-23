// Used by "node --test". Prints one line of JSON per finished test, which is easy to read back.
export default async function* reporter(events) {
  for await (const { type, data } of events) {
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    if (data.details?.type === 'suite') continue;
    const error = data.details?.error;
    yield `${JSON.stringify({
      name: data.name,
      status: data.skip !== undefined || data.todo !== undefined ? 'skipped' : type === 'test:pass' ? 'passed' : 'failed',
      file: data.file,
      line: data.line,
      error: error ? String(error.cause?.message || error.message || error) : undefined,
    })}\n`;
  }
}
