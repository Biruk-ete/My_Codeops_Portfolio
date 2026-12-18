# Day 68 — Background Jobs Operations Runbook

## 1. Overview

The application uses BullMQ and Redis for background processing.

| Queue            | Job                        | Purpose                                                  |
| ---------------- | -------------------------- | -------------------------------------------------------- |
| `notifications`  | `order-confirmation`       | Send order confirmation emails                           |
| `support-triage` | `classify-support-message` | Classify customer support messages using AI              |
| `maintenance`    | `orphan-image-sweep`       | Find and optionally delete unreferenced generated images |

The API creates jobs, and BullMQ workers process them separately from the original request.

## 2. Starting Redis

The local development environment uses Redis in Docker.

Check whether the Redis container is running:

```bash
docker ps
```

Start the existing container if it is stopped:

```bash
docker start addis-eats-redis
```

Check Redis connectivity:

```bash
docker exec -it addis-eats-redis redis-cli ping
```

Expected response:

```text
PONG
```

Redis configuration:

```env
REDIS_HOST=localhost
REDIS_PORT=6379
```

Never commit `.env` or expose credentials in logs or documentation.

## 3. Starting the application

From the API project directory:

```bash
npm run start:dev
```

The application should connect to Redis and register its BullMQ workers.

Monitor the application logs for job completion and failure messages.

## 4. Queue retry policies

### 4.1 Notifications

Order confirmation jobs use:

- Five attempts.
- Exponential backoff starting at 2 seconds.
- Up to 1,000 completed jobs retained.
- Failed jobs retained for investigation.
- A deterministic job ID based on the order ID.

Expected retry delays:

| Attempt | Delay before attempt |
| ------- | -------------------: |
| 1       |             No delay |
| 2       |            2 seconds |
| 3       |            4 seconds |
| 4       |            8 seconds |
| 5       |           16 seconds |

The notification worker uses a Redis lock and a sent-status marker to reduce duplicate processing.

**Important:** This does not guarantee exactly-once email delivery. If the email provider accepts a message and the application crashes before recording the sent status in Redis, a retry could send the email again. A production mail provider should support an idempotency key for stronger protection.

### 4.2 Support triage

Support classification jobs use:

- Five attempts.
- Exponential backoff starting at 2 seconds.
- Up to 1,000 completed jobs retained.
- Failed jobs retained for investigation.

The support API returns the created message without waiting for AI classification.

If queue submission fails, the support message remains stored with a pending status and the failure is logged. Because the repository is currently in memory, that record is not durable across an API restart.

### 4.3 Maintenance

Orphan-image cleanup jobs use:

- Three attempts.
- Exponential backoff starting at 5 seconds.
- Up to 1,000 completed jobs retained.
- Failed jobs retained for investigation.

The weekly scheduler runs at 03:00 on Sunday in the `Africa/Addis_Ababa` timezone.

The scheduler only enqueues work. The maintenance worker performs the scan.

A date-based job ID prevents duplicate scheduling for the same date.

## 5. Redis outage policy

The current application uses a best-effort queue submission policy for notifications and support triage.

| Operation              | Behavior when queue submission fails                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| Order notification     | The order is created; the queue failure is logged. The confirmation email may not be sent. |
| Support classification | The support message is created with pending status; the queue failure is logged.           |
| Maintenance scheduling | The scheduling failure is logged. The next scheduled run can try again.                    |

This policy keeps non-critical background work from unnecessarily blocking API requests.

However, failed queue submissions need monitoring and a recovery process. For production, consider a transactional outbox or another durable mechanism to prevent business events from being lost between database writes and queue submission.

## 6. Orphan-image cleanup safety

The maintenance worker defaults to dry-run mode.

```env
ORPHAN_CLEANUP_ENABLED=false
```

In dry-run mode:

- The worker scans storage.
- It identifies generated image files that are not referenced by the repositories.
- It checks that candidate files are at least 24 hours old.
- It logs candidates.
- It does not delete files.

Deletion is enabled only when `ORPHAN_CLEANUP_ENABLED=true`.

**Keep deletion disabled in the current development project.**

The repositories are in memory. After an API restart, previously stored references may be missing even though their image files still exist. Therefore, an image could be incorrectly identified as an orphan.

A 24-hour grace period does not solve this persistence problem.

Before enabling deletion in production, use durable repositories and verify that every storage reference is included in the scan.

## 7. Failure testing and recovery procedures

Three failure scenarios were deliberately tested to verify how BullMQ workers handle errors and interruptions.

### Test 1 — External dependency failure (mailer failure)

**Scenario:** The mailer fails every time it attempts to send an order confirmation email.

**How it was tested:**

The standalone `test-notification-retries.cjs` script simulated a mailer failure.

**Observed result:**

- BullMQ attempted the job five times.
- Exponential backoff increased the delay between attempts.
- The job eventually entered the `failed` state.
- The failure was logged.

**Recovery procedure:**

1. Check the application logs for the job ID and error.
2. Check whether the mail provider is available.
3. Fix the underlying mailer problem.
4. Inspect the failed job before retrying it.
5. Retry the job using an appropriate recovery process.

### Test 2 — Worker interruption during backoff

**Scenario:** Worker A stops after a job fails its first attempt and enters the retry backoff period.

**How it was tested:**

The standalone `test-worker-restart.cjs` script:

1. Created a job.
2. Started Worker A.
3. Deliberately failed the first attempt.
4. Stopped Worker A during the backoff period.
5. Started Worker B.

**Observed result:**

- Worker A stopped during backoff.
- The job remained in Redis.
- Worker B processed the second attempt.
- The job completed successfully.

**Recovery procedure:**

1. Check whether Redis is running.
2. Restart the application or worker process.
3. Allow BullMQ to resume processing eligible jobs.
4. Check the job state and logs.
5. Confirm that the job completed successfully.

**Limitation:** This test covered a graceful worker stop during backoff. It did not simulate a hard process crash while a job was actively executing.

### Test 3 — Invalid job and missing record

**Scenario:** The notification worker receives an unsupported job name or a job referencing an order that does not exist.

**How it was tested:**

The `notification.processor.spec.ts` unit tests covered:

- Unsupported notification job names.
- Missing orders.
- Missing customers.
- Missing restaurants.

**Observed result:**

- The processor detected the invalid job or missing record.
- It logged the error.
- It threw the error so BullMQ could apply its retry policy.

**Recovery procedure:**

1. Inspect the failed job name and payload.
2. Verify that the referenced business record exists.
3. Check whether the job was created with valid data.
4. Correct the underlying data or job creation logic.
5. Retry only after confirming that the problem is resolved.

### Failure-testing conclusion

The tests demonstrate that BullMQ can retry failed jobs, retain jobs during worker interruption in the tested backoff scenario, and report invalid job data.

They also demonstrate why background job processors must validate their inputs and be designed to handle repeated execution safely.

## 8. Acceptance-test commands

Run the relevant unit tests:

```bash
npm test -- --runInBand src/support
```

```bash
npm test -- --runInBand src/orders/processors/notification.processor.spec.ts
```

```bash
npm test -- --runInBand src/maintenance
```

Check TypeScript:

```bash
npx tsc --noEmit
```

Build the application:

```bash
npm run build
```

The standalone scripts used for the Day 68 runtime checks are:

- `test-notification-retries.cjs`
- `test-worker-restart.cjs`
- `test-duplicate-jobs.cjs`

Run them from the project root when Redis is available.

These scripts use separate test queues rather than the application's production queue names.

## 9. Day 68 verification record

| Acceptance criterion                                                                                   | Verification                                                                      |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Event-loop lag increases during synchronous blocking and stays low during worker-thread CSV generation | Verified                                                                          |
| A failing notification job retries five times with exponential backoff                                 | Verified with an isolated BullMQ test                                             |
| A job survives a worker stopping during backoff                                                        | Verified with a second worker; hard crash during active processing was not tested |
| Duplicate job submission is deduplicated                                                               | Verified using a deterministic job ID; processor also checks sent status          |
| Scheduled orphan sweep is enqueued and processed                                                       | Verified in dry-run mode                                                          |
| Completed and failed jobs are logged                                                                   | Processor logging implemented and unit-tested                                     |

## 10. Operational limitations

The current project is a development implementation.

- Business repositories are in memory.
- Redis stores queue state, but does not make business records durable.
- Notification delivery is not guaranteed exactly once.
- Support messages whose queue submission fails need a recovery mechanism.
- Maintenance deletion remains unsafe until repository references are durable.
- A date-based scheduler job ID is deduplication, not a general distributed lock.
- Production monitoring should use NestJS Observe after its module and credentials are configured.
