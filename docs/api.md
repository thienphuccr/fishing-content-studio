# API

Base: `http://localhost:{PORT}/api/v1` (`PORT` defaults to `3001`)

All personal routes require `Authorization: Bearer <token>`. Records are scoped to the authenticated `userId` from JWT. `passwordHash` is never returned. Clients cannot send `userId` on create/update (`forbidNonWhitelisted`).

Unknown, missing, or other-user IDs return **404**. Validation and whitelist failures return **400**.

## Error format

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": ["title must be longer than or equal to 1 characters"],
  "timestamp": "2026-11-20T10:00:00.000Z",
  "path": "/api/v1/ideas"
}
```

`message` is a string or string array.

## List format

```json
{
  "data": [],
  "pagination": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
}
```

Shared query params:

| Param | Default | Notes |
| --- | --- | --- |
| `page` | 1 | ≥ 1 |
| `limit` | 20 | 1–100 |
| `order` | `desc` | `asc` or `desc` |
| `sort` | module default | whitelist only; invalid value → 400 |
| `search` | — | module-specific text search |

There is no `/workspace` dump endpoint.

## Auth

JWT + bcrypt login. No register.

### `POST /auth/login`

Request:

```json
{ "email": "admin@fishinglab.vn", "password": "********" }
```

Response:

```json
{
  "accessToken": "<jwt>",
  "user": { "id": "...", "email": "admin@fishinglab.vn", "displayName": "Admin", "role": "ADMIN" }
}
```

### `GET /auth/me`

Returns the public `user` object.

## Ideas

Sort: `createdAt` (default `updatedAt`), `updatedAt`, `title`, `priority`, `status`  
Filter: `status`, `category`, `priority`, `source`  
Search: `title`, `description`, `notes`

- `GET /ideas`
- `GET /ideas/:id`
- `POST /ideas`
- `PATCH /ideas/:id`
- `DELETE /ideas/:id`

Create:

```json
{
  "title": "Review máy 8000",
  "category": "GEAR_REVIEW",
  "description": "",
  "targetAudience": "",
  "contentAngle": "",
  "priority": "MEDIUM",
  "status": "BACKLOG",
  "source": "MANUAL",
  "notes": ""
}
```

Enums: `IdeaCategory` `FISHING_KNOWLEDGE|GEAR_REVIEW|FISH_SPECIES|FISHING_TIPS|PRODUCT_PROMOTION|ENTERTAINMENT`; `IdeaStatus` `BACKLOG|SELECTED|IN_PRODUCTION|COMPLETED|ARCHIVED`; `IdeaPriority` `LOW|MEDIUM|HIGH`; `IdeaSource` `MANUAL|RESEARCH|DEMO`.

## Scripts

Sort: `createdAt`, `updatedAt` (default), `title`, `estimatedDuration`, `status`  
Filter: `status`, `ideaId`  
Search: `title`, `hook`, `caption`

- `GET /scripts`
- `GET /scripts/:id` (includes `scenes` ordered by `sceneOrder`)
- `POST /scripts` (optional nested `scenes` on create only)
- `PATCH /scripts/:id` (does not replace scenes)
- `DELETE /scripts/:id`

Create:

```json
{
  "title": "Kịch bản máy 8000",
  "ideaId": null,
  "hook": "",
  "introduction": "",
  "mainContent": "",
  "conclusion": "",
  "caption": "",
  "hashtags": ["#cau"],
  "estimatedDuration": 45,
  "voiceStyle": "",
  "status": "DRAFT",
  "scenes": [{ "sceneOrder": 1, "duration": 5, "narration": "Hook", "visualDescription": "", "screenText": "", "transition": "" }]
}
```

`ideaId` must belong to the current user, or be omitted/null.

Script status: `DRAFT|REVIEW|APPROVED|ARCHIVED`.

## Script scenes

Nested under a script. Ownership is the parent script's `userId`. A scene ID from another script returns 404.

- `GET /scripts/:scriptId/scenes` — paginated, ordered by `sceneOrder` asc
- `GET /scripts/:scriptId/scenes/:sceneId`
- `POST /scripts/:scriptId/scenes`
- `PATCH /scripts/:scriptId/scenes/:sceneId`
- `DELETE /scripts/:scriptId/scenes/:sceneId`
- `POST /scripts/:scriptId/scenes/reorder`

Reorder body:

```json
{ "sceneIds": ["uuid-scene-2", "uuid-scene-1"] }
```

`sceneIds` must contain every scene of that script exactly once. Resulting `sceneOrder` is 1-based.

## Calendar (ContentPost)

Sort: `createdAt`, `updatedAt`, `title`, `scheduledAt` (default), `publishedAt`, `status`  
Filter: `status`, `platform`, `scriptId`, `from`, `to` (`from`/`to` apply to `scheduledAt`)  
Search: `title`, `notes`

- `GET /calendar`
- `GET /calendar/:id` (includes `products` and `analytics`)
- `POST /calendar`
- `PATCH /calendar/:id`
- `DELETE /calendar/:id`

Create:

```json
{
  "title": "Post máy 8000",
  "platform": "TIKTOK",
  "scriptId": null,
  "scheduledAt": "2026-11-21T09:00:00.000Z",
  "publishedAt": null,
  "status": "PLANNED",
  "externalPostId": null,
  "notes": ""
}
```

`scriptId` must belong to the current user, or be omitted/null.

Platform: `TIKTOK|YOUTUBE_SHORTS|FACEBOOK_REELS`  
Status: `PLANNED|IN_PRODUCTION|READY_FOR_REVIEW|APPROVED|PUBLISHED|FAILED|CANCELLED`

## Products

Sort: `createdAt`, `updatedAt` (default), `name`, `price`, `status`  
Filter: `status`, `category`  
Search: `name`, `brand`, `description`

- `GET /products`
- `GET /products/:id` (includes `posts`)
- `POST /products`
- `PATCH /products/:id`
- `DELETE /products/:id`

Create:

```json
{
  "name": "Máy 8000",
  "brand": "Fishing Lab",
  "category": "REEL",
  "description": "",
  "price": 2500000,
  "currency": "VND",
  "productUrl": "",
  "affiliateUrl": "",
  "imageUrl": "",
  "status": "RESEARCHING",
  "notes": ""
}
```

Category: `ROD|REEL|LINE|LURE|BAIT|ACCESSORY|OTHER`  
Status: `RESEARCHING|ACTIVE|INACTIVE|ARCHIVED`

## Product posts

Links a product to a content post. Both must belong to the current user.

Sort: `createdAt`  
Filter: `productId`, `contentPostId`

- `GET /product-posts`
- `GET /product-posts/:id`
- `POST /product-posts`
- `PATCH /product-posts/:id`
- `DELETE /product-posts/:id`

Create:

```json
{ "productId": "...", "contentPostId": "..." }
```

Duplicate pair → 409.

## Analytics (PostAnalytics)

Sort: `recordedAt` (default), `createdAt`, `views`, `likes`, `comments`, `shares`, `saves`, `clicks`, `orders`, `revenue`  
Filter: `contentPostId`, `from`, `to` (`recordedAt`)  
Search: `notes`

- `GET /analytics`
- `GET /analytics/:id`
- `POST /analytics`
- `PATCH /analytics/:id`
- `DELETE /analytics/:id`

Create:

```json
{
  "contentPostId": "...",
  "recordedAt": "2026-11-20T00:00:00.000Z",
  "views": 100,
  "likes": 10,
  "comments": 2,
  "shares": 1,
  "saves": 3,
  "clicks": 4,
  "orders": 0,
  "revenue": 0,
  "notes": ""
}
```

`contentPostId` must belong to the current user. Metrics default to 0 and must be ≥ 0. `recordedAt` defaults to now.

## Dashboard

### `GET /dashboard`

Aggregates **only** the current user's PostgreSQL rows. No hardcoded stats.

```json
{
  "totalIdeas": 8,
  "totalScripts": 1,
  "plannedPosts": 1,
  "publishedPosts": 0,
  "totalProducts": 1,
  "totalViews": 0,
  "totalLikes": 0,
  "totalComments": 0,
  "totalShares": 0,
  "totalSaves": 0,
  "totalClicks": 0,
  "totalOrders": 0,
  "totalRevenue": 0,
  "ideasByStatus": { "BACKLOG": 8 },
  "ideasByCategory": { "GEAR_REVIEW": 3 },
  "scriptsByStatus": { "DRAFT": 1 },
  "postsByStatus": { "PLANNED": 1 },
  "postsByPlatform": { "TIKTOK": 1 },
  "productsByStatus": { "RESEARCHING": 1 },
  "analyticsByDay": [{ "date": "2026-11-20", "views": 0, "likes": 0, "comments": 0, "revenue": 0 }],
  "upcomingPosts": [],
  "recentPosts": []
}
```

`analyticsByDay` covers the last 14 UTC days (zeros filled). Use totals + `ideasByCategory` / `postsByPlatform` / `analyticsByDay` for StatCards and charts.

## Users

### `GET /users/me`

Same public user object as `GET /auth/me`. Requires JWT.

## CORS and environment

API listens on `PORT` (default `3001`). CORS `origin` comes from `WEB_ORIGIN` (default `http://localhost:5173` and `5174`). Comma-separated values are accepted. Origins `*.ngrok-free.app` / `*.ngrok.app` are also allowed for `npm run tunnel`.

Local Vite proxies `/api` to the API, so the browser usually does not hit CORS during `npm run dev`.

## Auth failures

| Case | Status |
| --- | --- |
| Wrong password / unknown email | 401, message `Email hoặc mật khẩu không đúng.` |
| Missing token | 401 |
| Invalid or expired JWT | 401 |

Responses never include `passwordHash`, JWT, or stack traces.

## Phase 1 — not implemented

No register, password change, profile update, AI, TikTok publishing, FFmpeg/video, or Studio/Production endpoints.
