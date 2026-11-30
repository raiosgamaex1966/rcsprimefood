import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireTenantAuth } from "../_shared/auth.ts";

const ALLOWED_MIMES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const MAX_BYTES = 5 * 1024 * 1024;

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST") {
    return jsonResponse(req, null, "Método não permitido.", 405);
  }

  try {
    const auth = await requireTenantAuth(req);
    if (!auth) {
      return jsonResponse(req, null, "Sessão inválida ou expirada.", 401);
    }

    const contentType = req.headers.get("content-type") ?? "";
    let fileBytes: Uint8Array;
    let mimeType = "";
    let folder = "products";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const reqFolder = String(formData.get("folder") ?? "products");
      folder = ["products", "store"].includes(reqFolder) ? reqFolder : "products";

      if (!(file instanceof File)) {
        return jsonResponse(req, null, "Arquivo de imagem não encontrado.", 400);
      }

      mimeType = file.type;
      if (!ALLOWED_MIMES[mimeType]) {
        return jsonResponse(req, null, "Formato inválido. Envie JPG, PNG, WEBP ou GIF.", 400);
      }
      if (file.size > MAX_BYTES) {
        return jsonResponse(req, null, "Imagem muito grande. Limite máximo de 5 MB.", 400);
      }

      fileBytes = new Uint8Array(await file.arrayBuffer());
    } else {
      const body = await req.json().catch(() => ({}));
      const dataUrl = String(body.data_url ?? "");
      const reqFolder = String(body.folder ?? "products");
      folder = ["products", "store"].includes(reqFolder) ? reqFolder : "products";

      const match = dataUrl.match(/^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        return jsonResponse(req, null, "Payload de imagem inválido.", 400);
      }
      mimeType = match[1];
      if (!ALLOWED_MIMES[mimeType]) {
        return jsonResponse(req, null, "Formato inválido. Envie JPG, PNG, WEBP ou GIF.", 400);
      }

      const binStr = atob(match[2]);
      if (binStr.length > MAX_BYTES) {
        return jsonResponse(req, null, "Imagem muito grande. Limite máximo de 5 MB.", 400);
      }
      fileBytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i += 1) {
        fileBytes[i] = binStr.charCodeAt(i);
      }
    }

    const ext = ALLOWED_MIMES[mimeType];
    const objectPath = `${auth.tenantId}/${folder}/${crypto.randomUUID()}.${ext}`;

    const { error: uploadErr } = await auth.admin.storage
      .from("bv-media")
      .upload(objectPath, fileBytes, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadErr) {
      return jsonResponse(req, null, "Erro ao enviar imagem para o bucket bv-media.", 500);
    }

    const { data: pubData } = auth.admin.storage.from("bv-media").getPublicUrl(objectPath);

    return jsonResponse(
      req,
      {
        url: pubData.publicUrl,
        path: objectPath,
        bucket: "bv-media",
      },
      null,
      201,
    );
  } catch {
    return jsonResponse(req, null, "Erro interno no upload de mídia.", 500);
  }
});
