# Addis Eats API – Postman Tests

This directory contains the Postman collection and local environment template for testing the Addis Eats API.

## Collection folders

| Folder            | Purpose                           |
| ----------------- | --------------------------------- |
| 00 Setup          | Register and log in test accounts |
| 01 Restaurants    | Restaurant endpoints              |
| 02 Orders         | Order endpoints                   |
| 03 Dishes         | Dish endpoints                    |
| 04 Security       | Security tests                    |
| 05 Access control | Role and permission tests         |
| 06 Async          | Health, worker, and queue tests   |

## Local environment

1. Import or open the collection in Postman.
2. Create a local environment using `environments/Addis Eats - Local.environment.example.yaml` as a template.
3. Set the local API URL and provide the required test account credentials.
4. Keep the real environment file private. Do not commit passwords, API keys, or tokens.

The local API base URL is:

`http://localhost:3000/api/v1`

A staging environment has not yet been configured.

## Running the collection

Start the API and its required services first.

Run the collection using Postman CLI:

```bash
postman collection run "postman/collections/Addis Eats API" \
  -e "postman/environments/Addis Eats - Local.environment.yaml"
```

To run only the asynchronous tests:

```bash
postman collection run "postman/collections/Addis Eats API" \
  -e "postman/environments/Addis Eats - Local.environment.yaml" \
  -i "06 Async"
```

Authenticate using the `00 Setup` folder before running protected requests. Avoid repeatedly running login requests in a short period because login rate limiting is enabled.

## Asynchronous support queue test

The `06 Async` folder contains a support-message request and a status-polling request.

The polling request checks the message status until processing completes or the retry limit is reached. It does not rely on a fixed sleep.

## Current status

The collection and local environment template are provided here.

Review the results of a collection run and resolve failed assertions before treating the full collection as passing.

Newman HTML reporting and a staging environment are not yet configured.
