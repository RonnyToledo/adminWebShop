import { captureServerError } from "@/lib/monitoring/capture";

export async function onRequestError(
  error,
  request,
  context,
) {
  await captureServerError(error, {
    route: request.path || context.routePath,
    method: request.method,
    request_id: request.headers.get("x-request-id") ?? undefined,
    metadata: {
      router: context.routerKind,
      route_type: context.routeType,
    },
  });
}
