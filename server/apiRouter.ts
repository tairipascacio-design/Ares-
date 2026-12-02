import { Request, Response } from "express";
import {
  organizeDictationWithGemini,
  refineChapterWithGemini,
  generateContinuationPrompts,
} from "./geminiService";
import {
  getBillingStatusForRequest,
  processVerifiedStripeWebhook,
  verifyLifetimeAccessForRequest,
} from "./billingService";

export async function handleOrganizeDictation(req: Request, res: Response) {
  try {
    const { dictation, book, mode, currentChapterId } = req.body;
    if (!dictation || typeof dictation !== "string") {
      res.status(400).json({ error: "Se requiere el texto del dictado." });
      return;
    }
    if (!book) {
      res.status(400).json({ error: "Se requiere el contexto del libro." });
      return;
    }

    const access = await verifyLifetimeAccessForRequest(req);
    if (!access.allowed) {
      res.status(access.statusCode).json({
        error: access.error,
        code: access.code,
        billingStatus: access.status,
      });
      return;
    }

    const result = await organizeDictationWithGemini(
      dictation,
      book,
      mode || "auto_chronology",
      currentChapterId
    );
    res.json({ ...result, billingStatus: access.status });
  } catch (error: any) {
    const status = error?.statusCode || 500;
    console.warn("Dictation API notice:", status, error?.message);
    res.status(status).json({
      error: error?.message || "Error procesando el dictado.",
    });
  }
}

export async function handleRefineChapter(req: Request, res: Response) {
  try {
    const { content, bookGenre, instruction } = req.body;
    if (!content) {
      res.status(400).json({ error: "Contenido del capítulo requerido." });
      return;
    }

    const access = await verifyLifetimeAccessForRequest(req);
    if (!access.allowed) {
      res.status(access.statusCode).json({
        error: access.error,
        code: access.code,
        billingStatus: access.status,
      });
      return;
    }

    const refined = await refineChapterWithGemini(
      content,
      bookGenre || "Novela",
      instruction ||
        "Transcripción fiel a tus palabras (solo puntuación, ortografía y formato editorial)"
    );
    res.json({ refinedText: refined, billingStatus: access.status });
  } catch (error: any) {
    const status = error?.statusCode || 500;
    console.warn("Refine API notice:", status, error?.message);
    res.status(status).json({
      error: error?.message || "Error al dar formato al capítulo.",
    });
  }
}

export async function handleContinuationPrompts(req: Request, res: Response) {
  try {
    const { book, currentChapterId } = req.body;
    if (!book) {
      res.status(400).json({ error: "Contexto del libro requerido." });
      return;
    }
    const prompts = await generateContinuationPrompts(book, currentChapterId);
    res.json({ prompts });
  } catch (error: any) {
    console.warn("Continuation prompts fallback:", error?.message);
    res.json({
      prompts: [
        "¿Qué detalle de aquel lugar o momento recuerdas con más claridad?",
        "¿Qué pasó justo antes o inmediatamente después de esa escena?",
        "¿Quién más estaba ahí y qué dijo o hizo en ese instante?",
        "¿Cómo te sentiste o qué pensamiento se te cruzó por la cabeza?",
      ],
    });
  }
}

export async function handleBillingStatus(req: Request, res: Response) {
  try {
    const status = await getBillingStatusForRequest(req);
    res.json(status);
  } catch (error: any) {
    res.status(500).json({
      error: error?.message || "Error consultando estado de licencia.",
    });
  }
}

export async function handleBillingWebhook(req: Request, res: Response) {
  try {
    const rawBody =
      typeof (req as any).rawBody === "string"
        ? (req as any).rawBody
        : JSON.stringify(req.body || {});
    const result = await processVerifiedStripeWebhook(
      rawBody,
      req.headers as Record<string, string | string[] | undefined>
    );
    res.json(result);
  } catch (error: any) {
    res.status(error?.statusCode || 400).json({
      error: error?.message || "Error procesando webhook de Stripe.",
    });
  }
}
