#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { resolveRepoRoot } from './paths.js';
import { registerScaffoldSpec } from './tools/scaffoldSpec.js';
import { registerUpdateTask } from './tools/updateTask.js';
import { registerCheckScope, registerProtectedPathsResource } from './tools/checkScope.js';

const repoRoot = resolveRepoRoot(process.argv.slice(2), import.meta.url);

const server = new McpServer({ name: 'popraviblok-dev', version: '0.1.0' });
registerScaffoldSpec(server, repoRoot);
registerUpdateTask(server, repoRoot);
registerCheckScope(server, repoRoot);
registerProtectedPathsResource(server);

await server.connect(new StdioServerTransport());
// stdout is the MCP channel: log only to stderr.
console.error(`popraviblok-dev MCP server running on stdio (repo: ${repoRoot})`);
