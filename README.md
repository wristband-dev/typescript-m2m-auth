<div align="center">
  <a href="https://wristband.dev">
    <picture>
      <img src="https://assets.wristband.dev/images/email_branding_logo_v1.png" alt="Wristband" width="297" height="64">
    </picture>
  </a>
  <p align="center">
    Enterprise-ready auth that is secure by default, truly multi-tenant, and ungated for small businesses.
  </p>
  <p align="center">
    <b>
      <a href="https://wristband.dev">Website</a> •
      <a href="https://docs.wristband.dev/">Documentation</a>
    </b>
  </p>
</div>

<br/>

---

<br/>

# Wristband Machine-to-Machine (M2M) Authentication SDK for TypeScript

[![npm](https://img.shields.io/npm/v/@wristband/typescript-m2m-auth)](https://www.npmjs.com/package/@wristband/typescript-m2m-auth)
[![version number](https://img.shields.io/github/v/release/wristband-dev/typescript-m2m-auth?color=green&label=version)](https://github.com/wristband-dev/typescript-m2m-auth/releases)
[![Actions Status](https://github.com/wristband-dev/typescript-m2m-auth/workflows/Test/badge.svg)](https://github.com/wristband-dev/typescript-m2m-auth/actions)
[![License](https://img.shields.io/github/license/wristband-dev/typescript-m2m-auth)](https://github.com/wristband-dev/typescript-m2m-auth/blob/main/LICENSE)

This TypeScript SDK enables Wristband machine-to-machine (M2M) OAuth2 clients to securely retrieve, cache, and refresh access tokens. Designed for server-to-server communication, it automates M2M token management with zero user interaction and zero runtime dependencies.

Compatible with Node.js, Deno, Bun, Cloudflare Workers, and other TypeScript server runtimes.

You can learn more about how authentication works in Wristband in our documentation:

- [Machine-to-machine Integration Pattern](https://docs.wristband.dev/docs/machine-to-machine-integration)

<br/>

---

## Table of Contents

- [Requirements](#requirements)
- [Usage](#usage)
  - [1) Installation](#1-installation)
  - [2) Wristband Configuration](#2-wristband-configuration)
  - [3) Configure the SDK](#3-configure-the-sdk)
  - [4) Prime the Token Cache on Server Startup](#4-prime-the-token-cache-on-server-startup)
  - [5) Use the Token](#5-use-the-token)
- [Token Caching and Refresh](#token-caching-and-refresh)
- [SDK Configuration Options](#sdk-configuration-options)
- [API](#api)
- [Runtime-specific Setup](#runtime-specific-setup)
- [Related Wristband SDKs](#related-wristband-sdks)
- [Wristband Express M2M Demo App](#wristband-express-m2m-demo-app)
- [Questions](#questions)

<br/>

## Requirements

- [Node.js](https://nodejs.org/) >= 20

<br/>

## Usage

### 1) Installation

```bash
# With npm
npm install @wristband/typescript-m2m-auth

# With yarn
yarn add @wristband/typescript-m2m-auth

# With pnpm
pnpm add @wristband/typescript-m2m-auth
```

<br/>

### 2) Wristband Configuration

1. First, make sure you have a Wristband account set up. You can [sign up here](https://dashboard-wristband.us.wristband.dev/signup).
2. From the Dashboard home page, add a new Application, and then navigate to the "Application Settings" side menu nav for that application. **Copy down the Application Vanity Domain from the top box.**
3. Next, navigate to the "OAuth2 Clients" side nav menu and create a Machine-to-Machine (M2M) OAuth2 Client. **Copy down the Client ID and Client Secret.**

<br/>

### 3) Configure the SDK

First, store your credentials securely. For local development, a `.env` file works well:

> [!NOTE]
> Never commit secrets to source control. Use environment variables or a secrets manager in production.

```
CLIENT_ID=<your-client-id>
CLIENT_SECRET=<your-client-secret>
APPLICATION_VANITY_DOMAIN=<your-domain.wristband.dev>
```

Then, instantiate the client once at module level with the `createWristbandM2MClient()` factory function so it is shared across requests:

```ts
import { createWristbandM2MClient } from '@wristband/typescript-m2m-auth';

export const wristbandM2MClient = createWristbandM2MClient({
  clientId: process.env.CLIENT_ID!,
  clientSecret: process.env.CLIENT_SECRET!,
  wristbandApplicationVanityDomain: process.env.APPLICATION_VANITY_DOMAIN!,
});
```

#### Multiple Instances

If you need to communicate with multiple Wristband Applications or use different OAuth2 clients, simply instantiate the client multiple times:

```ts
const wristbandM2MClient01 = createWristbandM2MClient({ ... });
const wristbandM2MClient02 = createWristbandM2MClient({ ... });
```

<br/>

### 4) Prime the Token Cache on Server Startup

Call `getToken()` during server startup to pre-load the token cache. This avoids a cold-start delay on the first request.

```ts
// Express
import express from 'express';
import { wristbandM2MClient } from './auth';

const app = express();

async function start() {
  try {
    await wristbandM2MClient.getToken();
  } catch (err) {
    console.error('[M2M AUTH] Failed to retrieve initial M2M token:', err);
  }

  app.listen(3000);
}

start();
```

<br/>

### 5) Use the Token

Call `getToken()` before any authenticated downstream request and pass the result as a Bearer token. If a downstream API returns a `401`, call `clearToken()` to force a fresh token on the next call.

```ts
async function callProtectedApi() {
  const token = await wristbandM2MClient.getToken();

  const response = await fetch('https://your-api.example.com/protected', {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (response.status === 401) {
    wristbandM2MClient.clearToken();
  }

  return response.json();
}
```

<br/>

## Token Caching and Refresh

The SDK automatically caches tokens in memory. On each `getToken()` call, the cached token is returned if still valid. When it expires, a new token is fetched automatically.

### Expiration Buffer

A buffer is subtracted from the token's expiration time to ensure the token is refreshed slightly before it actually expires. The default is 60 seconds.

```ts
createWristbandM2MClient({
  // ...
  tokenExpirationBuffer: 120, // Refresh 2 minutes before actual expiration
});
```

### Background Refresh

You can optionally enable proactive background refreshing at a fixed interval, independent of request activity:

```ts
createWristbandM2MClient({
  // ...
  backgroundTokenRefreshInterval: 900, // Refresh every 15 minutes
});
```

Background refresh failures are silently swallowed; they will not throw or affect foreground `getToken()` calls. If the token is still invalid after a failed background refresh, the next `getToken()` call will fetch a fresh one.

On Node.js, Deno, and Bun, `unref()` is called on the background timer so it will not prevent the process from exiting cleanly.

> [!NOTE]
> Background refresh is not suitable for serverless or edge runtimes (Cloudflare Workers, AWS Lambda, etc.) where the process does not persist between requests. Avoid setting `backgroundTokenRefreshInterval` in these environments and rely on `getToken()`'s built-in lazy refresh instead.

<br/>

## SDK Configuration Options

| Option | Type | Required | Default | Description |
| ------ | ---- | -------- | ------- | ----------- |
| `clientId` | `string` | Yes | — | The client ID of the Wristband M2M OAuth2 Client. |
| `clientSecret` | `string` | Yes | — | The client secret of the Wristband M2M OAuth2 Client. |
| `wristbandApplicationVanityDomain` | `string` | Yes | — | The vanity domain of the Wristband application. |
| `tokenExpirationBuffer` | `number` | No | `60` | Seconds to subtract from the token's expiration for early refresh. Must be >= 0. |
| `backgroundTokenRefreshInterval` | `number \| undefined` | No | `undefined` | Seconds between background refresh attempts. `undefined` disables background refresh. Minimum is 60 seconds when provided. |

<br/>

## API

### `createWristbandM2MClient(config)`

Factory function that creates and returns a new `WristbandM2MClient` instance.

```ts
const client = createWristbandM2MClient({ ... });
```

<br/>

### `WristbandM2MClient`

#### `getToken()`

Returns a valid access token, fetching a new one if the cache is empty or expired. Concurrent calls while a fetch is in flight are coalesced. Only one HTTP request is made regardless of how many callers are waiting. Retries up to 3 times on 5xx errors with 100ms between attempts. Fails immediately on 4xx or network errors.

```ts
const token = await client.getToken();
```

> [!NOTE]
> In serverless and edge runtimes (Cloudflare Workers, AWS Lambda, etc.), the in-memory token cache does not persist between requests. Each cold start will incur a token fetch. This is expected behaviour;  `getToken()` will still work correctly, it just cannot cache across invocations.

#### `clearToken()`

Clears the cached token. The next `getToken()` call will fetch a fresh one. Use this when a downstream API returns a `401`.

```ts
client.clearToken();
```

<br/>

## Runtime-specific Setup

### Node.js (20+)

No additional setup required. Install and use as shown above.

### Deno

```ts
import { createWristbandM2MClient } from 'npm:@wristband/typescript-m2m-auth';
```

### Bun

No additional setup required. Install and use as shown above.

### Cloudflare Workers

Instantiate the client outside the request handler to reuse it across requests within the same isolate:

```ts
import { createWristbandM2MClient } from '@wristband/typescript-m2m-auth';

const m2mClient = createWristbandM2MClient({
  clientId: env.CLIENT_ID,
  clientSecret: env.CLIENT_SECRET,
  wristbandApplicationVanityDomain: env.VANITY_DOMAIN,
});

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const token = await m2mClient.getToken();
    // ...
  },
};
```

<br/>

## Related Wristband SDKs

**[@wristband/typescript-jwt](https://github.com/wristband-dev/typescript-jwt)**

This SDK can work in tandem with the Wristband TypeScript JWT SDK for JWT validation. It handles JWT signature verification, token parsing, and JWKS key management. Refer to that GitHub repository for more information on JWT validation configuration and options.

<br/>

## Wristband Express M2M Demo App

You can check out the [Wristband Express M2M demo app](https://github.com/wristband-dev/m2m-expressjs-demo-app) to see this SDK in action. Refer to that GitHub repository for more information.

<br/>

## Questions

Reach out to the Wristband team at <support@wristband.dev> for any questions regarding this SDK.
