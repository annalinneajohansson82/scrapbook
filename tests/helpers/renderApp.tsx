import { File as NodeFile } from "node:buffer";
import { render } from "@testing-library/react";
import { App } from "../../src/App";
import { createApiClient, type ApiClient } from "../../src/api/client";
import { createTestApp, type TestAppHandle } from "./testApp";

async function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

async function encodeMultipartFormData(
  formData: FormData,
): Promise<{ body: Uint8Array; contentType: string }> {
  const boundary = `----ScrapbookTestBoundary${Math.random().toString(36).slice(2)}`;
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];

  for (const [name, value] of formData.entries()) {
    chunks.push(encoder.encode(`--${boundary}\r\n`));
    if (typeof value === "string") {
      chunks.push(encoder.encode(`Content-Disposition: form-data; name="${name}"\r\n\r\n`));
      chunks.push(encoder.encode(`${value}\r\n`));
    } else {
      const filename = "name" in value && typeof value.name === "string" ? value.name : "blob";
      const contentType = value.type || "application/octet-stream";
      chunks.push(
        encoder.encode(
          `Content-Disposition: form-data; name="${name}"; filename="${filename}"\r\n`,
        ),
      );
      chunks.push(encoder.encode(`Content-Type: ${contentType}\r\n\r\n`));
      chunks.push(await readBlobBytes(value));
      chunks.push(encoder.encode(`\r\n`));
    }
  }
  chunks.push(encoder.encode(`--${boundary}--\r\n`));

  const totalLength = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const body = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    body,
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

export function createInProcessApiClient(testApp: TestAppHandle): ApiClient {
  const fetcher: typeof fetch = async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (init?.body instanceof FormData) {
      const { body, contentType } = await encodeMultipartFormData(init.body);
      const headers: Record<string, string> = {};
      if (init.headers) {
        if (init.headers instanceof Headers) {
          init.headers.forEach((v, k) => {
            headers[k] = v;
          });
        } else if (Array.isArray(init.headers)) {
          for (const [k, v] of init.headers) {
            headers[k] = v;
          }
        } else {
          Object.assign(headers, init.headers);
        }
      }
      headers["Content-Type"] = contentType;
      // Vitest jsdom replaces globalThis.File with jsdom's File, which causes Node's
      // undici Request.formData() parser to fail webidl.is.File() during in-process
      // server handling. Temporarily swap in Node's native File only for app.request().
      const prevFile = globalThis.File;
      globalThis.File = NodeFile as unknown as typeof File;
      try {
        return await testApp.app.request(url, {
          ...init,
          headers,
          body: Buffer.from(body) as unknown as BodyInit,
        });
      } finally {
        globalThis.File = prevFile;
      }
    }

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
