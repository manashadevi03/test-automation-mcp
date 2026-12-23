# Test automation MCP server

Lets an AI assistant run tests and check API status when you ask in plain language. It uses [MCP](https://modelcontextprotocol.io) (Model Context Protocol), an open standard for connecting AI apps to tools.

> **You:** Run the orders tests. If something failed, tell me why.
>
> **Assistant:** uses `run_tests`, then `get_failure`, and explains the result

## Tools

| Tool | What it does |
| --- | --- |
| `list_test_suites` | Lists the test suites and what each one covers |
| `run_tests` | Runs one suite, or only the tests whose name contains some text |
| `get_failure` | Gives the full error of one failed test from the last run |
| `check_api_status` | Says if an API is UP, SLOW or DOWN |

## Try it

You need Node.js 22 or newer.

```
npm install
npm test
```

Expect **13 tests to pass**. They start the real server and talk to it with the official MCP client. No AI is needed.

**Use the tools by hand** in the official [MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector):

```
npx @modelcontextprotocol/inspector node src/index.js
```

## Connect it to Claude Desktop

1. In Claude Desktop, open **Settings**, then **Developer**, then **Edit Config**.
2. Add this, with the full path to your copy. On Windows, write every `\` twice.

```json
{
  "mcpServers": {
    "test-automation": {
      "command": "node",
      "args": ["C:\\Users\\you\\test-automation-mcp\\src\\index.js"]
    }
  }
}
```

If the file already has an `mcpServers` part, add only the `test-automation` entry to it.

3. Quit Claude Desktop completely and open it again.
4. In a second terminal, run `npm run demo-api`, so there are APIs to check.
5. Ask: "Which test suites do I have?", "Run the orders tests and explain any failure" or "Are my APIs working?"

**What you should see:** the `orders` suite has 2 passes and 1 failure, because of a bug planted on purpose. The users API is UP, orders is SLOW and payments is DOWN.

Other apps that support local MCP servers can use the same command.

## Use it for your own tests

Edit `config.json`. A suite is a list of Node.js test files in this folder. An API is an address and a time limit.

## Safety

- The AI can only choose names that are in `config.json`. It can't give a file path, a command or a web address.
- Tests start without a shell, so text from the AI can't become a command.
- A run stops after 50 seconds, and only one run can go at a time.
- If no test ran, or a file crashed, the result is an error and never a pass.

## Limits

- It runs tests written for the Node.js test runner. Playwright or Jest would need a small change in `src/run-tests.js`.
- An API counts as UP when it answers with a 2xx code. The content is not checked.
- Error messages are sent to the AI app, so don't print passwords or customer data in tests.

Built with help from Claude (AI).
