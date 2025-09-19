import { createRootRoute, Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import UnicornIntro from "@/components/UnicornIntro";

export const Route = createRootRoute({
	component: () => (
		<>
			<UnicornIntro />
			<Outlet />
			<TanStackRouterDevtools />
		</>
	),
});
