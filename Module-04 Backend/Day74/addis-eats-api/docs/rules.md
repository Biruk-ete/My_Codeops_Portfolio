# Addis Eats Authorization Rules

These six rules define the authorization requirements for Addis Eats.

| #   | Rule                                                     | Role? | Owner? | State? | Guard alone? |
| --- | -------------------------------------------------------- | ----- | ------ | ------ | ------------ |
| 1   | Staff may read any order                                 | Yes   | No     | No     | Yes          |
| 2   | A customer reads their own order                         | Yes   | Yes    | No     | Yes          |
| 3   | A customer cancels their own order only while PENDING    | Yes   | Yes    | Yes    | No           |
| 4   | A courier updates status only on orders assigned to them | Yes   | Yes    | No     | Yes          |
| 5   | A courier may only move ON_THE_WAY to DELIVERED          | Yes   | Yes    | Yes    | No           |
| 6   | A restaurant edits dishes only on its own menu           | Yes   | Yes    | No     | Yes          |

## Authorization principles

- Authentication identifies the caller.
- Roles determine which category of action a caller may perform.
- Ownership determines whether the resource belongs to or is assigned to the caller.
- State determines whether an action is currently permitted.
- Staff has a bypass for order policies.
- Inaccessible orders and dishes return 404 when revealing their existence would expose another user's resources.
- Authenticated users without permission receive 403 when the resource is visible but the requested action is not permitted.

## Policy actions

The order policy supports:

- read
- cancel
- updateStatus

The policy must deny unimplemented actions by default using an exhaustive `never` check.
