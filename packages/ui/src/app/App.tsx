import { AccessGate } from './AccessGate';
import { Shell } from './Shell';
import { ServicesProvider, type Services } from './services';
import { AppStateProvider } from './state';
import { appRoutes, type RouteDef } from './routes';

export function App({
  services,
  routes = appRoutes,
}: {
  services: Services;
  routes?: readonly RouteDef[];
}) {
  return (
    <ServicesProvider services={services}>
      <AccessGate provider={services.access}>
        <AppStateProvider>
          <Shell routes={routes} />
        </AppStateProvider>
      </AccessGate>
    </ServicesProvider>
  );
}
