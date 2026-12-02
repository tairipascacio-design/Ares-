import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from "firebase/auth";
import { auth, googleProvider } from "./firebase";
import { Header } from "./components/Header";
import { BottomTabBar, AppTab } from "./components/BottomTabBar";
import { RealisticBookView } from "./components/RealisticBookView";
import { DictationStudio } from "./components/DictationStudio";
import { ChapterEditor } from "./components/ChapterEditor";
import { CharactersTimelineModal } from "./components/CharactersTimelineModal";
import { ExportModal } from "./components/ExportModal";
import { NewBookModal } from "./components/NewBookModal";
import { ReorganizationModal } from "./components/ReorganizationModal";
import { SettingsModal } from "./components/SettingsModal";
import { PaywallModal } from "./components/PaywallModal";
import { OfflineIndicator } from "./components/OfflineIndicator";
import {
  AppVibrantTheme,
  Book,
  BookChapter,
  BookPaperTheme,
  DictationLog,
  OrganizeResult,
  PaywallReason,
} from "./types";
import {
  checkUserProStatus,
  DEFAULT_SAMPLE_BOOK,
  ensureUserProfile,
  loadActiveBookId,
  loadBooksFromStorage,
  saveActiveBookId,
  saveBookToCloud,
  saveBooksToStorage,
  subscribeUserBooks,
  subscribeUserProStatus,
} from "./utils/storage";
import { fetchBillingStatus } from "./utils/apiClient";

export default function App() {
  const [books, setBooks] = useState<Book[]>([DEFAULT_SAMPLE_BOOK]);
  const [activeBookId, setActiveBookId] = useState<string>(
    DEFAULT_SAMPLE_BOOK.id
  );

  const [activeTab, setActiveTab] = useState<AppTab>("dictation");
  const [vibrantTheme, setVibrantTheme] = useState<AppVibrantTheme>("sunset");
  const [paperTheme, setPaperTheme] = useState<BookPaperTheme>("classic");
  const [fontSize, setFontSize] = useState<number>(18);
  const [selectedChapterId, setSelectedChapterId] = useState<string>("");

  const [showExportModal, setShowExportModal] = useState(false);
  const [showNewBookModal, setShowNewBookModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [paywallReason, setPaywallReason] = useState<PaywallReason | null>(
    null
  );

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [isPro, setIsPro] = useState(false);

  const [reorganizationData, setReorganizationData] = useState<{
    result: OrganizeResult;
    rawText: string;
  } | null>(null);

  const cloudSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const verifyUserAccess = useCallback(
    async (targetUser?: User | null): Promise<boolean> => {
      const currentUser =
        targetUser !== undefined ? targetUser : auth?.currentUser ?? null;
      if (!currentUser) {
        setIsPro(false);
        return false;
      }

      let unlocked = false;
      try {
        unlocked = await checkUserProStatus(currentUser);
      } catch (err) {
        console.warn("Firestore license check notice:", err);
      }

      if (!unlocked) {
        try {
          const serverStatus = await fetchBillingStatus();
          if (serverStatus?.isPro) {
            unlocked = true;
          }
        } catch (err) {
          console.warn("Server license check notice:", err);
        }
      }

      setIsPro(unlocked);
      return unlocked;
    },
    []
  );

  // Monitor Firebase Authentication & Real-time Firestore License Listener
  useEffect(() => {
    if (!auth) return;

    let unsubscribePro: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);

      if (unsubscribePro) {
        unsubscribePro();
        unsubscribePro = undefined;
      }

      if (!firebaseUser) {
        setIsPro(false);
        setBooks([DEFAULT_SAMPLE_BOOK]);
        setActiveBookId(DEFAULT_SAMPLE_BOOK.id);
        return;
      }

      await ensureUserProfile(firebaseUser);
      await verifyUserAccess(firebaseUser);

      unsubscribePro = subscribeUserProStatus(firebaseUser, (proActive) => {
        if (proActive) {
          setIsPro(true);
        }
      });
    });

    return () => {
      unsubAuth();
      if (unsubscribePro) unsubscribePro();
    };
  }, [verifyUserAccess]);

  // Auto-close paywall as soon as lifetime license unlocks
  useEffect(() => {
    if (user && isPro && paywallReason) {
      setPaywallReason(null);
    }
  }, [user, isPro, paywallReason]);

  // Sync personal cloud books ONLY when authenticated with active Lifetime License
  useEffect(() => {
    if (!user || !isPro) {
      setBooks([DEFAULT_SAMPLE_BOOK]);
      setActiveBookId(DEFAULT_SAMPLE_BOOK.id);
      return;
    }

    let cancelled = false;
    let unsubscribeBooks: (() => void) | undefined;

    const syncPersonalBooks = async () => {
      try {
        const localBooks = loadBooksFromStorage().filter((b) => !b.isDemo);
        for (const localBook of localBooks) {
          await saveBookToCloud(user.uid, localBook);
        }
        if (cancelled) return;

        const savedActiveId = loadActiveBookId();
        unsubscribeBooks = subscribeUserBooks(user.uid, (cloudBooks) => {
          const merged = [...cloudBooks, DEFAULT_SAMPLE_BOOK];
          setBooks(merged);
          saveBooksToStorage(merged);
          setActiveBookId((prev) => {
            if (merged.some((b) => b.id === prev && !b.isDemo)) return prev;
            if (merged.some((b) => b.id === savedActiveId && !b.isDemo)) {
              return savedActiveId;
            }
            return cloudBooks[0]?.id || DEFAULT_SAMPLE_BOOK.id;
          });
        });
      } catch (err) {
        console.error("Cloud book sync error:", err);
      }
    };

    void syncPersonalBooks();

    return () => {
      cancelled = true;
      if (unsubscribeBooks) unsubscribeBooks();
    };
  }, [user, isPro]);

  const handleGoogleSignIn = async () => {
    if (!auth) {
      throw Object.assign(new Error("Firebase Auth no configurado"), {
        code: "auth/not-configured",
      });
    }
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureUserProfile(cred.user);
      const unlocked = await verifyUserAccess(cred.user);
      if (unlocked) {
        setPaywallReason(null);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (!auth) return;
    setAuthLoading(true);
    try {
      await signOut(auth);
      setIsPro(false);
      setBooks([DEFAULT_SAMPLE_BOOK]);
      setActiveBookId(DEFAULT_SAMPLE_BOOK.id);
    } finally {
      setAuthLoading(false);
    }
  };

  const currentBook = useMemo(() => {
    return (
      books.find((b) => b.id === activeBookId) ||
      books[0] ||
      DEFAULT_SAMPLE_BOOK
    );
  }, [books, activeBookId]);

  const personalBooks = useMemo(
    () => books.filter((b) => !b.isDemo),
    [books]
  );
  const hasPersonalBook = personalBooks.length > 0;

  useEffect(() => {
    if (user && isPro) {
      saveBooksToStorage(books);
    }
  }, [books, user, isPro]);

  useEffect(() => {
    if (currentBook) {
      if (user && isPro) {
        saveActiveBookId(currentBook.id);
      }
      if (
        !selectedChapterId ||
        !currentBook.chapters.some((c) => c.id === selectedChapterId)
      ) {
        if (currentBook.chapters.length > 0) {
          setSelectedChapterId(currentBook.chapters[0].id);
        }
      }
    }
  }, [currentBook?.id, user, isPro]);

  const totalWords = useMemo(() => {
    return currentBook.chapters.reduce((sum, ch) => {
      const words = ch.content.split(/\s+/).filter(Boolean).length;
      return sum + words;
    }, 0);
  }, [currentBook.chapters]);

  const scheduleCloudSync = (bookToSync: Book) => {
    if (!user || !isPro || bookToSync.isDemo) return;
    if (cloudSaveTimerRef.current) {
      clearTimeout(cloudSaveTimerRef.current);
    }
    cloudSaveTimerRef.current = setTimeout(() => {
      void saveBookToCloud(user.uid, bookToSync);
    }, 600);
  };

  const updateCurrentBook = (updates: Partial<Book>) => {
    if (!user || !isPro || currentBook.isDemo) return;
    const updatedBook: Book = {
      ...currentBook,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    setBooks((prevBooks) =>
      prevBooks.map((b) => (b.id === currentBook.id ? updatedBook : b))
    );
    scheduleCloudSync(updatedBook);
  };

  const handleSelectBook = (bookId: string) => {
    setActiveBookId(bookId);
    const target = books.find((b) => b.id === bookId);
    if (target && target.chapters.length > 0) {
      setSelectedChapterId(target.chapters[0].id);
    }
  };

  const handleRequestNewBook = () => {
    if (!user || !isPro) {
      setPaywallReason("books");
      return;
    }
    setShowNewBookModal(true);
  };

  const handleOpenExport = () => {
    if (!user || !isPro) {
      setPaywallReason("export");
      return;
    }
    setShowExportModal(true);
  };

  const handleCreateBook = (newBook: Book) => {
    if (!user || !isPro) {
      setPaywallReason("books");
      return;
    }
    setBooks((prev) => [newBook, ...prev.filter((b) => b.id !== newBook.id)]);
    setActiveBookId(newBook.id);
    if (newBook.chapters.length > 0) {
      setSelectedChapterId(newBook.chapters[0].id);
    }
    setActiveTab("dictation");
    void saveBookToCloud(user.uid, newBook);
  };

  const handleUpdateChapter = (
    chapterId: string,
    updates: Partial<BookChapter>
  ) => {
    if (!user || !isPro || currentBook.isDemo) return;
    const updatedChapters = currentBook.chapters.map((ch) =>
      ch.id === chapterId
        ? { ...ch, ...updates, updatedAt: new Date().toISOString() }
        : ch
    );
    updateCurrentBook({ chapters: updatedChapters });
  };

  const handleAddChapter = () => {
    if (!user || !isPro) {
      setPaywallReason("chapters");
      return;
    }
    if (currentBook.isDemo) {
      setShowNewBookModal(true);
      return;
    }
    const nextOrder = currentBook.chapters.length + 1;
    const now = new Date().toISOString();
    const newChapter: BookChapter = {
      id: `ch-${Date.now()}`,
      order: nextOrder,
      title: `Capítulo ${nextOrder}: Nuevo Capítulo`,
      summary: "Capítulo creado para continuar la obra.",
      content: "",
      createdAt: now,
      updatedAt: now,
    };
    updateCurrentBook({ chapters: [...currentBook.chapters, newChapter] });
    setSelectedChapterId(newChapter.id);
  };

  const handleDeleteChapter = (chapterId: string) => {
    if (!user || !isPro || currentBook.isDemo || currentBook.chapters.length <= 1) {
      return;
    }
    const filtered = currentBook.chapters.filter((c) => c.id !== chapterId);
    updateCurrentBook({ chapters: filtered });
    if (selectedChapterId === chapterId && filtered.length > 0) {
      setSelectedChapterId(filtered[0].id);
    }
  };

  const handleReorderChapter = (
    chapterId: string,
    direction: "up" | "down"
  ) => {
    if (!user || !isPro || currentBook.isDemo) return;
    const list = [...currentBook.chapters];
    const index = list.findIndex((c) => c.id === chapterId);
    if (index === -1) return;
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= list.length) return;

    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;

    const updated = list.map((c, idx) => ({ ...c, order: idx + 1 }));
    updateCurrentBook({ chapters: updated });
  };

  const handleApplyOrganizeResult = (
    result: OrganizeResult,
    rawText: string
  ) => {
    if (!user || !isPro || currentBook.isDemo) return;
    let chapters = [...currentBook.chapters];
    let newlyCreatedChapterId: string | undefined;

    result.placements.forEach((placement) => {
      if (placement.action === "create_chapter") {
        const nextOrder = placement.newChapterOrder || chapters.length + 1;
        const newChId = `ch-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        newlyCreatedChapterId = newChId;
        const now = new Date().toISOString();
        const newChapter: BookChapter = {
          id: newChId,
          order: nextOrder,
          title: placement.newChapterTitle || `Capítulo ${nextOrder}`,
          summary: placement.placementExplanation,
          content: placement.polishedText.trim(),
          createdAt: now,
          updatedAt: now,
        };

        if (
          placement.newChapterOrder &&
          placement.newChapterOrder <= chapters.length
        ) {
          chapters.splice(placement.newChapterOrder - 1, 0, newChapter);
        } else {
          chapters.push(newChapter);
        }
      } else {
        const targetId =
          placement.targetChapterId || selectedChapterId || chapters[0]?.id;
        const targetIndex = chapters.findIndex((c) => c.id === targetId);

        if (targetIndex !== -1) {
          const target = chapters[targetIndex];
          const existingContent = target.content.trim();
          const newContent =
            placement.action === "insert"
              ? existingContent
                ? `${placement.polishedText.trim()}\n\n${existingContent}`
                : placement.polishedText.trim()
              : existingContent
              ? `${existingContent}\n\n${placement.polishedText.trim()}`
              : placement.polishedText.trim();

          chapters[targetIndex] = {
            ...target,
            content: newContent,
            updatedAt: new Date().toISOString(),
          };
        } else if (chapters.length > 0) {
          chapters[0] = {
            ...chapters[0],
            content:
              (chapters[0].content ? chapters[0].content + "\n\n" : "") +
              placement.polishedText.trim(),
            updatedAt: new Date().toISOString(),
          };
        }
      }
    });

    chapters = chapters.map((c, idx) => ({ ...c, order: idx + 1 }));

    const characters = [...currentBook.characters];
    if (result.newCharacters && result.newCharacters.length > 0) {
      result.newCharacters.forEach((nc) => {
        if (
          nc.name &&
          !characters.some(
            (c) => c.name.toLowerCase() === nc.name.toLowerCase()
          )
        ) {
          characters.push({
            id: `char-${Date.now()}-${Math.random()}`,
            name: nc.name,
            role: nc.role,
            description: nc.description,
          });
        }
      });
    }

    const timeline = [...currentBook.timeline];
    if (result.newTimelineEvents && result.newTimelineEvents.length > 0) {
      result.newTimelineEvents.forEach((ne) => {
        timeline.push({
          id: `tl-${Date.now()}-${Math.random()}`,
          timeContext: ne.timeContext,
          event: ne.event,
        });
      });
    }

    const logItem: DictationLog = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      rawText,
      mode: "Transcripción Fiel y Orden Cronológico",
      explanation: result.analysisSummary,
      placementsCount: result.placements.length,
    };

    updateCurrentBook({
      chapters,
      characters,
      timeline,
      title: result.suggestedTitle || currentBook.title,
      synopsis: result.suggestedSynopsis || currentBook.synopsis,
      dictationHistory: [logItem, ...(currentBook.dictationHistory || [])],
    });

    if (newlyCreatedChapterId) {
      setSelectedChapterId(newlyCreatedChapterId);
    }

    setReorganizationData({ result, rawText });
  };

  const handleGoToDictationForChapter = (chapterId: string) => {
    if (!user || !isPro) {
      setPaywallReason("ai");
      return;
    }
    setSelectedChapterId(chapterId);
    setActiveTab("dictation");
  };

  return (
    <div
      className={`min-h-screen text-stone-100 flex flex-col antialiased selection:bg-rose-400 selection:text-stone-950 theme-${vibrantTheme} relative bg-stone-950`}
    >
      {/* Ambient Artwork Background with Dynamic Theme Color Overlays */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden no-print">
        {/* Base App Artwork Image */}
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-700 opacity-45 scale-105"
          style={{
            backgroundImage: `url('/assets/aistudio/1796196204734_f9bd39b3.jpg')`,
            filter: "brightness(0.75) contrast(1.15)",
          }}
        />
        {/* Dynamic Theme Color Tint Overlay (shifts tone according to selected theme) */}
        <div
          className="absolute inset-0 transition-colors duration-700 mix-blend-color opacity-60"
          style={{
            background: "var(--primary-gradient)",
          }}
        />
        {/* Atmospheric Theme Gradient Overlay (ensures perfect readability across all themes) */}
        <div
          className="absolute inset-0 transition-all duration-700"
          style={{
            background: "var(--bg-gradient)",
          }}
        />
      </div>

      <div className="relative z-10 flex flex-col flex-1">
        {/* Compact 1-Row Top Bar */}
        <Header
        currentBook={currentBook}
        allBooks={books}
        onSelectBook={handleSelectBook}
        onNewBook={handleRequestNewBook}
        onOpenSettings={() => setShowSettingsModal(true)}
        onOpenExport={handleOpenExport}
        onOpenPaywall={() => setPaywallReason("general")}
        isPro={isPro}
        totalWords={totalWords}
      />

      {/* Main Content Area with Bottom Bar Clearance */}
      <main className="flex-1 pb-24">
        {activeTab === "dictation" && (
          <DictationStudio
            currentBook={currentBook}
            hasPersonalBook={hasPersonalBook}
            isPro={isPro}
            onOpenNewBook={handleRequestNewBook}
            onApplyOrganizeResult={handleApplyOrganizeResult}
            onSelectChapter={(id) => {
              setSelectedChapterId(id);
              setActiveTab("reader");
            }}
            selectedChapterId={selectedChapterId}
            setSelectedChapterId={setSelectedChapterId}
            onTriggerPaywall={(reason) => setPaywallReason(reason)}
          />
        )}

        {activeTab === "editor" && (
          <ChapterEditor
            currentBook={currentBook}
            isPro={isPro}
            onUpdateChapter={handleUpdateChapter}
            onAddChapter={handleAddChapter}
            onDeleteChapter={handleDeleteChapter}
            onReorderChapter={handleReorderChapter}
            selectedChapterId={selectedChapterId}
            setSelectedChapterId={setSelectedChapterId}
            onGoToDictation={handleGoToDictationForChapter}
            onOpenNewBook={handleRequestNewBook}
            onTriggerPaywall={(reason) => setPaywallReason(reason)}
          />
        )}

        {activeTab === "reader" && (
          <RealisticBookView
            currentBook={currentBook}
            paperTheme={paperTheme}
            fontSize={fontSize}
            isPro={isPro}
            onGoToDictationForChapter={handleGoToDictationForChapter}
            selectedChapterId={selectedChapterId}
            setSelectedChapterId={setSelectedChapterId}
            onTriggerPaywall={(reason) => setPaywallReason(reason)}
          />
        )}

        {activeTab === "characters" && (
          <CharactersTimelineModal
            currentBook={currentBook}
            isPro={isPro}
            onUpdateBook={updateCurrentBook}
            onOpenNewBook={handleRequestNewBook}
          />
        )}
      </main>

      {/* Fixed Native Bottom Tab Bar */}
      <BottomTabBar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Reorganization Summary Modal */}
      {reorganizationData && (
        <ReorganizationModal
          result={reorganizationData.result}
          rawText={reorganizationData.rawText}
          onClose={() => setReorganizationData(null)}
          onViewChapter={(chId) => {
            if (chId) setSelectedChapterId(chId);
            setActiveTab("reader");
            setReorganizationData(null);
          }}
        />
      )}

      {/* Export Modal (.epub, .docx, PDF, .txt) */}
      {showExportModal && (
        <ExportModal
          currentBook={currentBook}
          onClose={() => setShowExportModal(false)}
          isPro={isPro}
          onTriggerPaywall={(reason) => {
            setShowExportModal(false);
            setPaywallReason(reason);
          }}
        />
      )}

      {/* New Book Modal */}
      {showNewBookModal && (
        <NewBookModal
          onClose={() => setShowNewBookModal(false)}
          onCreateBook={handleCreateBook}
        />
      )}

      {/* Settings Modal (Account, Lifetime License, Themes, FAQ) */}
      {showSettingsModal && (
        <SettingsModal
          onClose={() => setShowSettingsModal(false)}
          user={user}
          authLoading={authLoading}
          isPro={isPro}
          onGoogleSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
          onVerifyAccess={() => verifyUserAccess()}
          onOpenPaywall={(reason) => setPaywallReason(reason || "general")}
          vibrantTheme={vibrantTheme}
          setVibrantTheme={setVibrantTheme}
          paperTheme={paperTheme}
          setPaperTheme={setPaperTheme}
          fontSize={fontSize}
          setFontSize={setFontSize}
        />
      )}

      {/* Google Auth + Lifetime License Paywall Modal */}
      {paywallReason && (
        <PaywallModal
          reason={paywallReason}
          onClose={() => setPaywallReason(null)}
          user={user}
          authLoading={authLoading}
          onGoogleSignIn={handleGoogleSignIn}
          onVerifyAccess={() => verifyUserAccess()}
        />
      )}

      {/* Offline Indicator */}
      <OfflineIndicator />
      </div>
    </div>
  );
}
