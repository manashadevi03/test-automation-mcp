#!/usr/bin/env node
// Starts the server. An AI app such as Claude Desktop runs this file and talks to it through stdin and stdout.
// So never use console.log here: it would mix with the messages. Use console.error.
import fs from 'node:fs';
import path from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server.js';
import { ROOT } from './run-tests.js';

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
await createServer(config).connect(new StdioServerTransport());
console.error('test-automation MCP server is ready');
