import { render } from "@testing-library/react";
import { App } from "../../src/App";
import { createApiClient, type ApiClient } from "../../src/api/client";
import { createTestApp, type TestAppHandle } from "./testApp";

export function createInProcessApiClient(testApp: TestAppHandle): ApiClient {
  const fetcher: typeof fetch = async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    return testApp.app.request(url, init);
  };
  return createApiClient({ fetcher });
}

export function renderApp(existingTestApp?: TestAppHandle) {
  const testApp = existingTestApp ?? createTestApp();
  const api = createInProcessApiClient(testApp);

  const view = render(<App api={api} />);

  function reload() {
    view.unmount();
    const freshApi = createInProcessApiClient(testApp);
    return render(<App api={freshApi} />);
  }

  return {
    ...view,
    testApp,
    api,
    reload,
  };
}
