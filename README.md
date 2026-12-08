# Cake Delight 2.0

Cake Delight is a cake shop web application built from a React storefront and Node.js services. Customers can create accounts, browse cakes, manage a basket, pay by cash on delivery or Razorpay test mode, track orders, and leave reviews. Store administrators manage cakes, orders, and accounts.

## Contents

- [Architecture](#architecture)
- [Screenshots](#screenshots)
- [Features](#features)
- [Services and components](#services-and-components)
- [Run locally with Docker Compose](#run-locally-with-docker-compose)
- [Deploy to kind Kubernetes](#deploy-to-kind-kubernetes)
- [Secrets and configuration](#secrets-and-configuration)
- [Order and payment states](#order-and-payment-states)
- [API routes](#api-routes)
- [Troubleshooting](#troubleshooting)

## Architecture

The application keeps the existing GitOps path:

```text
GitHub -> Argo CD -> Kubernetes (kind) -> Cake Delight
```

At runtime, the browser uses one API origin. The frontend's Nginx server proxies `/api` requests to the gateway. The gateway validates JWTs and routes to the backend services.

<p align="center">
  <img src="docs/architecture.svg" alt="Cake Delight architecture: browser to frontend and gateway, gateway to application services, MongoDB collections, and RabbitMQ email delivery" width="100%">
</p>

The services use one MongoDB database with separate collections. They exchange IDs and use service APIs for cross-service details; there are no cross-service MongoDB joins. RabbitMQ is used only for order email events. Account-created and password-reset emails use internal HTTP requests. Cart operations are part of Order Service, while admin screens and permissions span services rather than running as a separate deployment.

Cart operations are part of Order Service. Admin is a set of role-protected screens and APIs across services; it is not a separate deployment.

## Screenshots

The Argo CD view shows the deployed Kubernetes application resources. The remaining screenshots show the customer storefront and the admin screens; the backend services do not each have a separate user interface.

### Argo CD deployment

![Cake Delight application and Kubernetes service graph in Argo CD](docs/screenshots/argocd-application.png)

### Cake catalogue

![Customer storefront with cake catalogue, category selector, and price filters](docs/screenshots/cake-catalogue.png)

### Basket and checkout

![Shopping basket with quantity controls and cash on delivery or Razorpay checkout options](docs/screenshots/basket-checkout.png)

### Customer orders

![Customer order history with order status tracking](docs/screenshots/customer-orders.png)

### Admin dashboard and order management

![Admin dashboard with catalogue and order management](docs/screenshots/admin-dashboard.png)

### Admin user management

![Admin user management with role, access, and account actions](docs/screenshots/admin-user-management.png)

## Features

- Customer signup, signin, password reset, profile, and account deletion by an administrator.
- Cake catalogue with categories, search, price filters, and product details.
- Basket item add, remove, quantity updates, and total calculation.
- Cash on delivery and Razorpay test checkout.
- Order history, tracking, eligible cancellation/refund, and admin status updates.
- Customer star ratings and written reviews.
- Administrator access for cakes, orders, and user accounts.
- Emails for new account creation, password reset, and order confirmation.

## Services and components

| Component | Responsibility | Port in cluster |
|---|---|---:|
| Frontend | React storefront, customer pages, admin dashboard | 80 |
| API Gateway | JWT validation, role checks, and service routing | 8080 |
| Auth Service | Accounts, passwords, JWTs, and admin roles | 3005 |
| User Service | Customer profiles | 3006 |
| Catalog Service | Cakes, categories, search, and catalogue administration | 3001 |
| Order Service | Basket, checkout, order history, and fulfillment status | 3002 |
| Payment Service | Razorpay test checkout, verification, and refunds | 3007 |
| Notification Service | SMTP email and RabbitMQ order events | 3004 |
| Rating Service | Cake ratings, reviews, and averages | 3003 |
| Admin operations | Role-protected UI and APIs across Auth, Catalog, and Order | - |

## Run locally with Docker Compose

Requirements: Docker Desktop with Docker Compose.

1. Create a root `.env` file. Keep it local and never commit it. The manual Kubernetes secret script requires separate 64-character hexadecimal values for `JWT_SECRET` and `INTERNAL_SERVICE_TOKEN`, an admin password of at least eight characters, and (when using Razorpay) a test key ID beginning with `rzp_test_`.

   ```dotenv
   JWT_SECRET=64-character-random-hex-value
   INTERNAL_SERVICE_TOKEN=different-64-character-random-hex-value
   ADMIN_EMAIL=store-admin@example.com
   ADMIN_PASSWORD=replace-with-a-unique-password
   RAZORPAY_KEY_ID=rzp_test_replace_with_test_key_id
   RAZORPAY_KEY_SECRET=replace_with_matching_test_key_secret
   ```

   Razorpay values are optional for COD-only use. This sample is illustrative; generate valid random secrets for your environment.
2. Set SMTP values in `notification-service/.env` if you want mail to reach an external inbox. To test locally without SMTP credentials, keep the Mailpit defaults.
3. From the repository root, start the stack:

   ```powershell
   docker compose up --build
   ```

4. Open the storefront at `http://localhost:3000`.

Useful local URLs:

- Mailpit inbox: `http://localhost:8025`
- RabbitMQ management: `http://localhost:15672`

The Compose `seed` service loads the starter cake catalogue on initial setup.

## Deploy to kind Kubernetes

The current manifests and image tags target the `cakedelight` namespace and a local kind cluster. The kind config maps the storefront to port `30080` and Mailpit to port `30025`.

1. Create the cluster if it does not already exist:

   ```powershell
   kind create cluster --name cakedelight --image kindest/node:v1.31.4 --config kind-config.yaml
   ```

2. Build the nine container images:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\build-images.ps1
   ```

3. Load them into kind:

   ```powershell
   kind load docker-image cakedelight/auth-service:latest cakedelight/user-service:latest cakedelight/payment-service:latest cakedelight/catalog-service:latest cakedelight/order-service:latest cakedelight/rating-service:latest cakedelight/notification-service:latest cakedelight/gateway:latest cakedelight/frontend:latest --name cakedelight
   ```

4. Create the namespace, deployments, and supporting resources by applying the manifests:

   ```powershell
   kubectl apply -f k8s/
   ```

5. For a manually managed local cluster, configure the root `.env` and `notification-service/.env`, then apply the secret values and restart workloads:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\apply-k8s-secrets.ps1
   powershell -ExecutionPolicy Bypass -File .\apply-mail-secret.ps1
   ```

   The secret scripts apply credentials from local ignored files and restart affected deployments. For an Argo CD managed cluster, provision the same Secret names using the existing sealed or external secret process and let Argo CD sync. Do not commit real credentials or plaintext Secret values.

   For an Argo CD managed cluster, provision the Secret names using the existing sealed or external secret process and let Argo CD sync. Do not commit real credentials or plaintext Secret values.

6. Seed a fresh database and wait for workloads to be Ready:

   ```powershell
   kubectl apply -f k8s/jobs/seed-job.yaml
   kubectl get pods -n cakedelight -w
   ```

   The seed job is needed on a fresh database.

7. Open the app and local mail inbox:

   - Storefront: `http://localhost:30080`
   - Mailpit: `http://localhost:30025`

When updating code, rebuild and load the affected image before restarting its deployment. Argo CD remains the deployment controller for GitOps-managed environments.

## Secrets and configuration

Keep the root `.env` and `notification-service/.env` out of Git. `.env.example` files contain placeholders only.

| Variable | Used by | Purpose |
|---|---|---|
| `JWT_SECRET` | Auth, Gateway | Signs and verifies application JWTs. Use a long random value. |
| `INTERNAL_SERVICE_TOKEN` | Auth, User, Order, Payment, Notification | Authenticates trusted service-to-service calls. Use a separate random value. |
| `ADMIN_EMAIL` | Auth | Email for the bootstrap administrator. |
| `ADMIN_PASSWORD` | Auth | Initial bootstrap administrator password. |
| `RAZORPAY_KEY_ID` | Payment | Razorpay test key ID, starting with `rzp_test_`. |
| `RAZORPAY_KEY_SECRET` | Payment | Matching Razorpay test key secret. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Notification | SMTP server and transport settings. |
| `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Notification | SMTP account, app password, and sender address. |

For Gmail, use an App Password with 2-Step Verification enabled, not the normal account password. Local Kubernetes defaults to Mailpit; it captures email and does not deliver it externally. Set real SMTP settings through the secret workflow to send external email.

On first Auth Service startup, `ADMIN_EMAIL` and `ADMIN_PASSWORD` create or promote the configured bootstrap admin. Public signup creates customer accounts. An administrator cannot delete their own account or the last active admin.

## Order and payment states

| Situation | Order status | Payment status |
|---|---|---|
| Basket | `BASKET` | `NOT_REQUIRED` |
| Razorpay checkout started | `PENDING_PAYMENT` | `PENDING` |
| COD checkout completed | `PLACED` | `COD_PENDING` |
| Razorpay payment verified | `PLACED` | `PAID` |
| Fulfillment underway | `PROCESSING` or `OUT_FOR_DELIVERY` | Depends on payment method |
| Delivered | `DELIVERED` | Retains its payment status |
| Refunded online order | `CANCELLED` | `REFUND_PENDING` or `REFUNDED` |

An online cancellation sends a refund request before the order is marked cancelled. Razorpay refunds require the payment to be captured. In test mode, test credentials and test transactions must be used.

## API routes

All browser requests go through the gateway at `/api`. The gateway supplies authenticated user identity headers to backend services; clients must not set those headers themselves.

| Prefix | Main operations |
|---|---|
| `/api/auth` | `POST /signup`, `/signin`, `/forgot-password`, `/reset-password`; admin `GET /admin/users`, `PATCH` or `DELETE /admin/users/:id` |
| `/api/user` | `GET /profile`, `PATCH /profile`; admin `GET /admin/profiles` |
| `/api/catalog` | `GET /cakes`, `/cakes/categories`, `/cakes/:id`; admin cake create, update, and delete under `/admin/cakes` |
| `/api/order` | Basket, checkout, `GET /orders/mine`, order details and cancellation; admin `/admin/orders` and status updates |
| `/api/payment` | `GET /config`, `POST /payments/orders`, `/payments/verify`, `/payments/refunds`; `GET /payments/:orderId` |
| `/api/rating` | `POST /ratings`, `GET /ratings/:cakeId`, `GET /ratings/:cakeId/average`, `GET /ratings/averages` |
| `/api/notification` | Admin-only `GET /notifications` for stored order email outcomes |

Internal service endpoints are not public APIs. They require `INTERNAL_SERVICE_TOKEN` and should only be called by trusted services.

## Troubleshooting

### Check workload health and logs

```powershell
kubectl get pods -n cakedelight
kubectl logs deployment/order-service -n cakedelight --since=30m
kubectl logs deployment/payment-service -n cakedelight --since=30m
kubectl logs deployment/notification-service -n cakedelight --since=30m
kubectl logs deployment/auth-service -n cakedelight --since=30m
```

### Email does not arrive

- Check notification logs for SMTP authentication errors or `535` responses.
- Confirm `mail-secret` was updated and the notification deployment restarted.
- In local kind, check Mailpit at `http://localhost:30025`; Mailpit is an inbox viewer, not an external mail relay.
- Account-created email is sent to the signup address only after a successful new signup. Existing accounts are not emailed retroactively.
- Order email events are published for COD checkout and after Razorpay payment verification.

### Razorpay checkout or refund fails

- Confirm the key ID and secret are a matching test-mode pair.
- Refunds are available only for captured payments. An authorized payment must be captured before a refund can be submitted.
- Check `payment-service` logs and confirm the updated image is loaded into kind.

### Cakes do not appear

- Confirm MongoDB and Catalog Service pods are Ready.
- Run the seed job against a fresh database and inspect its logs:

  ```powershell
  kubectl logs job/seed-catalog -n cakedelight
  ```

### Code changes do not appear in kind

Build the affected image, load it into kind, then restart its deployment. A pod restart alone does not rebuild a local Docker image.
