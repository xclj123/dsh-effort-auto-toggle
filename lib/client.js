window.__ModuleLoader__.load({
	id: "dsh-effort-auto-toggle",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region locales.ts
		const NS = "effort-auto-toggle";
		const zh = {
			"btn.auto": "自动",
			"btn.onHint": "自动调度已开启：按消息复杂度在 low/high/max 之间自动选择推理等级。点击关闭，回到人工选择。",
			"btn.offHint": "自动调度已关闭：使用模型弹窗里人工选择的推理等级。点击开启自动调度。",
			"btn.unavailable": "设置命名空间不可用，无法切换",
			"btn.lastDecision": "上次判定",
			"btn.scorer": "评分器",
			"label.model": "模型",
			"label.effort": "思考",
			"label.tokens": "输出",
			"label.clickHint": "点击回到这条回复的开头",
			"effort.unknown": "auto",
			"keytip.title": "配置打分（推荐）",
			"keytip.body": "不配 key 也能用：启发式按关键词与长度打分。配置 OpenAI 兼容 key 后由小模型逐条打分，换挡更准；key 只写入本机插件配置。以后想换 key：设置 → 插件市场 → 已安装 → dsh-effort-auto-toggle。",
			"keytip.keyPlaceholder": "sk-…（OpenAI 兼容 key）",
			"keytip.advanced": "高级（端点 / 模型）",
			"keytip.advancedHide": "收起高级",
			"keytip.baseUrlPlaceholder": "端点，默认 https://api.minimaxi.com/v1",
			"keytip.modelPlaceholder": "打分模型，默认 MiniMax-M3",
			"keytip.save": "保存并启用打分",
			"keytip.heuristic": "仍用启发式",
			"keytip.close": "关闭（之后点亮时不再提示）"
		};
		const en = {
			"btn.auto": "Auto",
			"btn.onHint": "Auto scheduling ON: reasoning effort is picked per message between low/high/max. Click to turn off and go back to manual.",
			"btn.offHint": "Auto scheduling OFF: the manual effort picker rules. Click to enable auto scheduling.",
			"btn.unavailable": "Settings namespace unavailable, cannot toggle",
			"btn.lastDecision": "last decision",
			"btn.scorer": "scorer",
			"label.model": "Model",
			"label.effort": "Effort",
			"label.tokens": "Output",
			"label.clickHint": "Click to jump back to the start of this reply",
			"effort.unknown": "auto",
			"keytip.title": "Set up scoring (recommended)",
			"keytip.body": "Works keyless: heuristic scoring by keywords and length. Add an OpenAI-compatible key and a small model scores each message for better tier picks. The key stays in your local plugin config. To change it later: Settings > Plugin Market > Installed > dsh-effort-auto-toggle.",
			"keytip.keyPlaceholder": "sk-... (OpenAI-compatible key)",
			"keytip.advanced": "Advanced (endpoint / model)",
			"keytip.advancedHide": "Hide advanced",
			"keytip.baseUrlPlaceholder": "Endpoint, default https://api.minimaxi.com/v1",
			"keytip.modelPlaceholder": "Scorer model, default MiniMax-M3",
			"keytip.save": "Save & enable scoring",
			"keytip.heuristic": "Keep heuristic",
			"keytip.close": "Close (won't ask again)"
		};
		const ja = {
			"btn.auto": "自動",
			"btn.onHint": "自動スケジューリングはオンです：メッセージの複雑さに応じて low/high/max を自動で選びます。クリックでオフにし、手動選択に戻ります。",
			"btn.offHint": "自動スケジューリングはオフです：モデル選択の手動設定が優先されます。クリックで自動スケジューリングを有効にします。",
			"btn.unavailable": "設定名前空間が利用できないため切り替えできません",
			"btn.lastDecision": "前回の判定",
			"btn.scorer": "スコアラー",
			"label.model": "モデル",
			"label.effort": "思考",
			"label.tokens": "出力",
			"label.clickHint": "クリックでこの返信の先頭に戻る",
			"effort.unknown": "auto",
			"keytip.title": "スコアリングを設定（推奨）",
			"keytip.body": "キーなしでも使えます：キーワードと長さによるヒューリスティック判定です。OpenAI 互換のキーを設定すると小型モデルが各メッセージを採点し、段階の選択がより正確になります。キーは本機のプラグイン設定にのみ保存されます。後で変更するには：設定 → プラグインマーケット → インストール済み → dsh-effort-auto-toggle。",
			"keytip.keyPlaceholder": "sk-…（OpenAI 互換キー）",
			"keytip.advanced": "詳細設定（エンドポイント / モデル）",
			"keytip.advancedHide": "詳細を閉じる",
			"keytip.baseUrlPlaceholder": "エンドポイント、既定 https://api.minimaxi.com/v1",
			"keytip.modelPlaceholder": "採点モデル、既定 MiniMax-M3",
			"keytip.save": "保存してスコアリングを有効化",
			"keytip.heuristic": "ヒューリスティックのまま",
			"keytip.close": "閉じる（次回から表示しない）"
		};
		const es = {
			"btn.auto": "Auto",
			"btn.onHint": "Programación automática ACTIVADA: el esfuerzo de razonamiento se elige por mensaje entre low/high/max. Haz clic para desactivarla y volver a la selección manual.",
			"btn.offHint": "Programación automática DESACTIVADA: manda el selector manual de esfuerzo. Haz clic para activarla.",
			"btn.unavailable": "El espacio de nombres de ajustes no está disponible, no se puede alternar",
			"btn.lastDecision": "última decisión",
			"btn.scorer": "evaluador",
			"label.model": "Modelo",
			"label.effort": "Esfuerzo",
			"label.tokens": "Salida",
			"label.clickHint": "Haz clic para volver al inicio de esta respuesta",
			"effort.unknown": "auto",
			"keytip.title": "Configurar la puntuación (recomendado)",
			"keytip.body": "Funciona sin clave: puntuación heurística por palabras clave y longitud. Si añades una clave compatible con OpenAI, un modelo pequeño puntúa cada mensaje y la elección de nivel mejora. La clave solo se guarda en la configuración local del plugin. Para cambiarla luego: Ajustes > Mercado de plugins > Instalados > dsh-effort-auto-toggle.",
			"keytip.keyPlaceholder": "sk-… (clave compatible con OpenAI)",
			"keytip.advanced": "Avanzado (endpoint / modelo)",
			"keytip.advancedHide": "Ocultar avanzado",
			"keytip.baseUrlPlaceholder": "Endpoint, por defecto https://api.minimaxi.com/v1",
			"keytip.modelPlaceholder": "Modelo de puntuación, por defecto MiniMax-M3",
			"keytip.save": "Guardar y activar la puntuación",
			"keytip.heuristic": "Mantener la heurística",
			"keytip.close": "Cerrar (no volver a preguntar)"
		};
		const fr = {
			"btn.auto": "Auto",
			"btn.onHint": "Planification automatique ACTIVÉE : l'effort de raisonnement est choisi par message entre low/high/max. Cliquez pour la désactiver et revenir au choix manuel.",
			"btn.offHint": "Planification automatique DÉSACTIVÉE : le sélecteur manuel d'effort fait foi. Cliquez pour l'activer.",
			"btn.unavailable": "Espace de noms des réglages indisponible, impossible de basculer",
			"btn.lastDecision": "dernière décision",
			"btn.scorer": "évaluateur",
			"label.model": "Modèle",
			"label.effort": "Effort",
			"label.tokens": "Sortie",
			"label.clickHint": "Cliquez pour revenir au début de cette réponse",
			"effort.unknown": "auto",
			"keytip.title": "Configurer la notation (recommandé)",
			"keytip.body": "Fonctionne sans clé : notation heuristique par mots-clés et longueur. Ajoutez une clé compatible OpenAI et un petit modèle note chaque message pour un meilleur choix de niveau. La clé reste dans la configuration locale du plugin. Pour la changer plus tard : Réglages > Marché des plugins > Installés > dsh-effort-auto-toggle.",
			"keytip.keyPlaceholder": "sk-… (clé compatible OpenAI)",
			"keytip.advanced": "Avancé (endpoint / modèle)",
			"keytip.advancedHide": "Masquer l'avancé",
			"keytip.baseUrlPlaceholder": "Endpoint, par défaut https://api.minimaxi.com/v1",
			"keytip.modelPlaceholder": "Modèle de notation, par défaut MiniMax-M3",
			"keytip.save": "Enregistrer et activer la notation",
			"keytip.heuristic": "Garder l'heuristique",
			"keytip.close": "Fermer (ne plus demander)"
		};
		const de = {
			"btn.auto": "Auto",
			"btn.onHint": "Automatische Planung AN: Der Denkaufwand wird pro Nachricht zwischen low/high/max gewählt. Klicken, um sie auszuschalten und zur manuellen Wahl zurückzukehren.",
			"btn.offHint": "Automatische Planung AUS: Es gilt die manuelle Aufwandsauswahl. Klicken, um sie einzuschalten.",
			"btn.unavailable": "Einstellungs-Namespace nicht verfügbar, Umschalten nicht möglich",
			"btn.lastDecision": "letzte Entscheidung",
			"btn.scorer": "Bewerter",
			"label.model": "Modell",
			"label.effort": "Aufwand",
			"label.tokens": "Ausgabe",
			"label.clickHint": "Klicken, um zum Anfang dieser Antwort zu springen",
			"effort.unknown": "auto",
			"keytip.title": "Bewertung einrichten (empfohlen)",
			"keytip.body": "Funktioniert ohne Schlüssel: heuristische Bewertung nach Stichwörtern und Länge. Mit einem OpenAI-kompatiblen Schlüssel bewertet ein kleines Modell jede Nachricht und die Stufenwahl wird genauer. Der Schlüssel bleibt in der lokalen Plugin-Konfiguration. Später ändern: Einstellungen > Plugin-Markt > Installiert > dsh-effort-auto-toggle.",
			"keytip.keyPlaceholder": "sk-… (OpenAI-kompatibler Schlüssel)",
			"keytip.advanced": "Erweitert (Endpoint / Modell)",
			"keytip.advancedHide": "Erweitert ausblenden",
			"keytip.baseUrlPlaceholder": "Endpoint, Standard https://api.minimaxi.com/v1",
			"keytip.modelPlaceholder": "Bewertungsmodell, Standard MiniMax-M3",
			"keytip.save": "Speichern und Bewertung aktivieren",
			"keytip.heuristic": "Heuristik beibehalten",
			"keytip.close": "Schließen (nicht mehr fragen)"
		};
		const ru = {
			"btn.auto": "Авто",
			"btn.onHint": "Автоподбор включён: уровень рассуждений выбирается для каждого сообщения между low/high/max. Нажмите, чтобы выключить и вернуться к ручному выбору.",
			"btn.offHint": "Автоподбор выключен: действует ручной выбор уровня. Нажмите, чтобы включить автоподбор.",
			"btn.unavailable": "Пространство имён настроек недоступно, переключение невозможно",
			"btn.lastDecision": "последнее решение",
			"btn.scorer": "оценщик",
			"label.model": "Модель",
			"label.effort": "Усилие",
			"label.tokens": "Вывод",
			"label.clickHint": "Нажмите, чтобы вернуться к началу этого ответа",
			"effort.unknown": "auto",
			"keytip.title": "Настроить оценку (рекомендуется)",
			"keytip.body": "Работает без ключа: эвристическая оценка по ключевым словам и длине. С ключом, совместимым с OpenAI, небольшая модель оценивает каждое сообщение, и выбор уровня точнее. Ключ хранится только в локальной конфигурации плагина. Изменить позже: Настройки > Магазин плагинов > Установленные > dsh-effort-auto-toggle.",
			"keytip.keyPlaceholder": "sk-… (ключ, совместимый с OpenAI)",
			"keytip.advanced": "Дополнительно (endpoint / модель)",
			"keytip.advancedHide": "Скрыть дополнительное",
			"keytip.baseUrlPlaceholder": "Endpoint, по умолчанию https://api.minimaxi.com/v1",
			"keytip.modelPlaceholder": "Модель оценки, по умолчанию MiniMax-M3",
			"keytip.save": "Сохранить и включить оценку",
			"keytip.heuristic": "Оставить эвристику",
			"keytip.close": "Закрыть (больше не спрашивать)"
		};
		const pt = {
			"btn.auto": "Auto",
			"btn.onHint": "Agendamento automático ATIVADO: o esforço de raciocínio é escolhido por mensagem entre low/high/max. Clique para desativar e voltar à escolha manual.",
			"btn.offHint": "Agendamento automático DESATIVADO: vale o seletor manual de esforço. Clique para ativar.",
			"btn.unavailable": "Namespace de configurações indisponível, não é possível alternar",
			"btn.lastDecision": "última decisão",
			"btn.scorer": "pontuador",
			"label.model": "Modelo",
			"label.effort": "Esforço",
			"label.tokens": "Saída",
			"label.clickHint": "Clique para voltar ao início desta resposta",
			"effort.unknown": "auto",
			"keytip.title": "Configurar a pontuação (recomendado)",
			"keytip.body": "Funciona sem chave: pontuação heurística por palavras-chave e comprimento. Com uma chave compatível com OpenAI, um modelo pequeno pontua cada mensagem e a escolha de nível fica melhor. A chave fica apenas na configuração local do plugin. Para mudar depois: Configurações > Mercado de plugins > Instalados > dsh-effort-auto-toggle.",
			"keytip.keyPlaceholder": "sk-… (chave compatível com OpenAI)",
			"keytip.advanced": "Avançado (endpoint / modelo)",
			"keytip.advancedHide": "Ocultar avançado",
			"keytip.baseUrlPlaceholder": "Endpoint, padrão https://api.minimaxi.com/v1",
			"keytip.modelPlaceholder": "Modelo de pontuação, padrão MiniMax-M3",
			"keytip.save": "Salvar e ativar a pontuação",
			"keytip.heuristic": "Manter a heurística",
			"keytip.close": "Fechar (não perguntar de novo)"
		};
		//#endregion
		//#region settings-scope (0.2.x configForms)
		// The settings service keys forms by profile entry id (= package name).
		// Resolve at every render: the service may appear after apply(), and the
		// browser boot may prefix entry ids (take the part after the last colon).
		const PKG_SCOPE_NS = "dsh-effort-auto-toggle";
		function scopeCandidates(ctx) {
			const list = [];
			try {
				const fiber = ctx && ctx.fiber;
				const entry = fiber ? fiber.entry : null;
				const raw = entry ? (entry.options && entry.options.id) || entry.id : null;
				if (typeof raw === "string" && raw !== "") {
					const colon = raw.lastIndexOf(String.fromCharCode(58));
					list.push(colon === -1 ? raw : raw.slice(colon + 1));
				}
			} catch {}
			list.push(PKG_SCOPE_NS);
			return list;
		}
		function resolveScope(ctx) {
			try {
				const forms = ctx && ctx.configForms;
				if (!forms || typeof forms.get !== "function") return null;
				const candidates = scopeCandidates(ctx);
				let ns = candidates[candidates.length - 1];
				try {
					const mirror = typeof forms.describe === "function" ? forms.describe() : null;
					const snap = mirror && typeof mirror.getSnapshot === "function" ? mirror.getSnapshot() : null;
					const view = snap && snap.view;
					const served = view && Array.isArray(view.namespaces) ? view.namespaces : null;
					if (served) {
						for (const cand of candidates) {
							if (served.some((row) => row && row.ns === cand)) { ns = cand; break; }
						}
					}
				} catch (err) {
					try { console.error("[effort-auto-toggle] form.set failed:", err && err.message ? err.message : err); } catch { /* no console */ }
				}
				const scope = forms.get(ns);
				return scope && typeof scope.getSnapshot === "function" ? scope : null;
			} catch {
				return null;
			}
		}
		function scopeSet(scope, key, value) {
			try {
				const pending = scope && scope.set(key, value);
				if (pending && typeof pending.catch === "function") pending.catch(() => {});
			} catch {}
		}
		// 0.2.7: host 0.2.2-rc.1 replaced the form.set client write path; the
		// official channel (permission-presets precedent) is the remote.settings
		// RPC: update(ns, patch, revision). Falls back to scope.set when the
		// service or the describe mirror is unavailable.
		let remoteSettingsRef = null;
		let ctxRef = null;
		function remoteSet(scope, patch) {
			const fallback = () => {
				for (const key of Object.keys(patch)) scopeSet(scope, key, patch[key]);
			};
			const loud = (stage, e) => {
				try { console.error("[effort-auto-toggle] " + stage + " write failed:", e && e.message ? e.message : e); } catch { /* no console */ }
			};
			try {
				const svc = (ctxRef && ctxRef.remote && ctxRef.remote.settings && typeof ctxRef.remote.settings.update === "function")
					? ctxRef.remote.settings
					: remoteSettingsRef;
				const forms = ctxRef && ctxRef.configForms;
				const mirror = forms && typeof forms.describe === "function" ? forms.describe() : null;
				if (svc && typeof svc.update === "function" && mirror && typeof mirror.getSnapshot === "function") {
					const snap = mirror.getSnapshot();
					const view = snap && snap.view;
					const rows = view && Array.isArray(view.namespaces) ? view.namespaces : [];
					const row = rows.find((entry) => entry && entry.ns === PKG_SCOPE_NS);
					if (row && typeof row.revision === "number") {
						const pending = svc.update(PKG_SCOPE_NS, patch, row.revision);
						if (pending && typeof pending.then === "function") {
							pending.then((res) => {
								if (res && res.ok) {
									if (typeof mirror.acceptView === "function" && res.value) mirror.acceptView(res.value);
								} else {
									const err = res && res.error;
									let detail = "not ok";
									try { detail = String((err && err.stack) || (err && err.message) || JSON.stringify(res)).split("\n").slice(0, 6).join(" <- ").slice(0, 500); } catch { /* unserializable */ }
									loud("remote", "refused: " + detail + " | rev=" + row.revision);
									fallback();
								}
							}).catch((err) => { loud("remote", err); fallback(); });
							return;
						}
						if (pending && pending.ok) {
							if (typeof mirror.acceptView === "function" && pending.value) mirror.acceptView(pending.value);
							return;
						}
					}
				}
			} catch (err) {
				loud("remote", err);
			}
			loud("remote", "service/mirror unavailable, falling back");
			fallback();
		}
		//#endregion
		//#region model-selection face (0.1.6)
		// `conversation.input.right` is a scope:"session" slot, so the occupant's
		// inject callback receives the sessionId. The client sessions service
		// exposes per-session projections; the host `modelSelection` unit folds
		// request/header events, so its wire view's `lastUsed` IS the effort the
		// latest request actually ran with (override included). Subscribing that
		// face gives the button a live "what tier is running right now" read.
		// 0.2.0: effort levels are model-specific ("low", "highx", "ultra", ...)
		// and already English wire ids — display them verbatim, no mapping.
		let sessionsRef = null;
		function modelFace(ctx, sessionId) {
			try {
				const sessions = sessionsRef
					|| (ctx && typeof ctx.get === "function" ? ctx.get("sessions") : null)
					|| (ctx && ctx.sessions)
					|| null;
				if (!sessions || typeof sessions.binding !== "function") return null;
				if (typeof sessionId !== "string" || sessionId === "") return null;
				const binding = sessions.binding(sessionId);
				const projections = binding && binding.session && binding.session.projections;
				const face = projections && typeof projections.faceOf === "function" ? projections.faceOf("modelSelection") : null;
				return face && typeof face.subscribe === "function" && typeof face.getSnapshot === "function" ? face : null;
			} catch {
				return null;
			}
		}
		function lastUsedEffortLabel(sel) {
			const effort = sel && sel.lastUsed && typeof sel.lastUsed.reasoningEffort === "string" ? sel.lastUsed.reasoningEffort : null;
			return effort && effort.length > 0 ? effort : null;
		}
		//#endregion

		//#region keytip.tsx
		/**
		* First-run key setup hint (0.2.4). While scheduling is armed, the
		* classifier is `minimax`, and no API key is stored, a small popover
		* above the toggle offers three paths: paste a key (saved straight
		* into the plugin settings through configForms), keep the keyless
		* heuristic mode, or dismiss. A dismiss is remembered in localStorage.
		*/
		const KEYTIP_LS_KEY = "dsh-effort-auto-toggle:keytip-dismissed";
		function keytipDismissed() {
			try {
				return globalThis.localStorage && globalThis.localStorage.getItem(KEYTIP_LS_KEY) === "1";
			} catch {
				return false;
			}
		}
		function KeyTipCard({ t, scope }) {
			const [hidden, setHidden] = (0, react.useState)(false);
			const [advanced, setAdvanced] = (0, react.useState)(false);
			let draftKey = "";
			let draftUrl = "";
			let draftModel = "";
			if (hidden || keytipDismissed()) return null;
			const inputStyle = {
				width: "100%",
				marginTop: "6px",
				background: "rgba(0,0,0,.05)",
				color: "inherit",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.4))",
				borderRadius: "6px",
				padding: "6px 8px",
				fontSize: "12px",
				boxSizing: "border-box"
			};
			const primaryBtn = {
				marginTop: "8px",
				marginRight: "8px",
				padding: "5px 10px",
				fontSize: "12px",
				borderRadius: "6px",
				cursor: "pointer",
				border: "1px solid rgba(34,211,238,.9)",
				background: "linear-gradient(135deg, #22d3ee 0%, #0ea5e9 100%)",
				color: "#05242b",
				fontWeight: 600
			};
			const ghostBtn = {
				padding: "5px 10px",
				fontSize: "12px",
				borderRadius: "6px",
				cursor: "pointer",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.4))",
				background: "transparent",
				color: "inherit"
			};
			const rememberDismiss = () => {
				try {
					if (globalThis.localStorage) globalThis.localStorage.setItem(KEYTIP_LS_KEY, "1");
				} catch { }
			};
			const save = () => {
				const key = draftKey.trim();
				if (!key) return;
				const patch = {};
				const url = draftUrl.trim();
				if (url) patch.minimaxBaseUrl = url;
				const model = draftModel.trim();
				if (model) patch.minimaxModel = model;
				let snap = null;
				try { snap = scope && typeof scope.getSnapshot === "function" ? scope.getSnapshot() : null; } catch { snap = null; }
				const current = (snap && snap.value) || {};
				const envRef = typeof current.minimaxApiKeyEnv === "string" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(current.minimaxApiKeyEnv.trim())
					? current.minimaxApiKeyEnv.trim() : "MINIMAX_API_KEY";
				const creds = ctxRef && ctxRef.remote && ctxRef.remote.credentials;
				if (creds && typeof creds.set === "function") {
					// 0.5.0: the secret goes straight to the host credential store.
					// It never enters plugin settings, ledger rows, logs or this UI state.
					try {
						const pending = creds.set(envRef, key);
						if (pending && typeof pending.catch === "function") pending.catch((e) => { try { console.error("[effort-auto-toggle] credentials.set failed:", e && e.message ? e.message : e); } catch { } });
						if (Object.keys(patch).length > 0) remoteSet(scope, patch);
					} catch (e) { try { console.error("[effort-auto-toggle] credentials.set failed:", e && e.message ? e.message : e); } catch { } return; }
					rememberDismiss();
					setHidden(true);
					return;
				}
				// Pre-credentials host: legacy plain setting, kept only for compatibility.
				patch.minimaxApiKey = key;
				remoteSet(scope, patch);
				rememberDismiss();
				setHidden(true);
			};
			const keepHeuristic = () => {
				remoteSet(scope, { mode: "heuristic" });
				rememberDismiss();
				setHidden(true);
			};
			return (0, react_jsx_runtime.jsxs)("div", {
				style: {
					position: "absolute",
					bottom: "calc(100% + 8px)",
					right: 0,
					width: "360px",
					maxWidth: "80vw",
					zIndex: 60,
					background: "rgba(255,255,255,.94)",
					color: "#23272f",
					border: "1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.4))",
					borderRadius: "10px",
					boxShadow: "0 10px 26px rgba(0,0,0,.16)",
					padding: "12px 14px",
					fontSize: "12px",
					lineHeight: "18px",
					textAlign: "left"
				},
				"aria-label": "effort-auto-toggle-keytip",
				children: [
					(0, react_jsx_runtime.jsxs)("div", {
						style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" },
						children: [
							(0, react_jsx_runtime.jsx)("strong", { children: t("keytip.title") }),
							(0, react_jsx_runtime.jsx)("button", {
								type: "button",
								title: t("keytip.close"),
								onClick: () => { rememberDismiss(); setHidden(true); },
								style: { background: "transparent", border: "none", color: "inherit", cursor: "pointer", fontSize: "13px", lineHeight: 1 },
								children: "\u2715"
							})
						]
					}),
					(0, react_jsx_runtime.jsx)("div", { style: { marginTop: "4px", opacity: 0.9 }, children: t("keytip.body") }),
					(0, react_jsx_runtime.jsx)("input", {
						type: "password",
						placeholder: t("keytip.keyPlaceholder"),
						"aria-label": "effort-auto-toggle-keytip-key",
						onChange: (e) => { draftKey = (e && e.target && e.target.value) || ""; },
						style: inputStyle
					}),
					(0, react_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setAdvanced(!advanced),
						style: { marginTop: "6px", padding: "2px 6px", fontSize: "11px", ...ghostBtn },
						children: advanced ? t("keytip.advancedHide") : t("keytip.advanced")
					}),
					advanced ? (0, react_jsx_runtime.jsxs)("div", { children: [
						(0, react_jsx_runtime.jsx)("input", {
							type: "text",
							placeholder: t("keytip.baseUrlPlaceholder"),
							"aria-label": "effort-auto-toggle-keytip-baseurl",
							onChange: (e) => { draftUrl = (e && e.target && e.target.value) || ""; },
							style: inputStyle
						}),
						(0, react_jsx_runtime.jsx)("input", {
							type: "text",
							placeholder: t("keytip.modelPlaceholder"),
							"aria-label": "effort-auto-toggle-keytip-model",
							onChange: (e) => { draftModel = (e && e.target && e.target.value) || ""; },
							style: inputStyle
						})
					] }) : null,
					(0, react_jsx_runtime.jsxs)("div", { children: [
						(0, react_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: save,
							style: primaryBtn,
							"aria-label": "effort-auto-toggle-keytip-save",
							children: t("keytip.save")
						}),
						(0, react_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: keepHeuristic,
							style: { ...ghostBtn, marginTop: "8px" },
							"aria-label": "effort-auto-toggle-keytip-heuristic",
							children: t("keytip.heuristic")
						})
					] })
				]
			});
		}
		//#endregion

		//#region AutoToggleButton.tsx
		/**
		* The composer auto toggle — the plugin's effort entry point.
		* Lit (cyan pill + glow): scheduling ON, complexity scoring picks
		* low/high/max per message. Dim: manual effort picking rules again.
		* State lives in the settings namespace `effort-auto-toggle` key
		* `autoOn`, so the host half sees the flip on the next request.
		*/
		function AutoToggleButton({ t, scope, sessionId, ctx }) {
			const safeScope = scope && typeof scope.subscribe === "function" && typeof scope.getSnapshot === "function" ? scope : null;
			let snapshot;
			try {
				snapshot = (0, react.useSyncExternalStore)((listener) => (safeScope ? safeScope.subscribe(listener) : () => {}), () => (safeScope ? safeScope.getSnapshot() : void 0));
			} catch {
				snapshot = void 0;
			}
			const face = modelFace(ctx, sessionId);
			let sel;
			try {
				sel = (0, react.useSyncExternalStore)((listener) => (face ? face.subscribe(listener) : () => {}), () => (face ? face.getSnapshot() : void 0));
			} catch {
				sel = void 0;
			}
			const unavailable = !safeScope || !snapshot || snapshot.status !== "ready";
			const readonly = unavailable; // writable no longer gates the click: 0.2.2 reports it differently
			const value = (snapshot && snapshot.value) || {};
			const autoOn = value.autoOn === true;
			const tierLabel = lastUsedEffortLabel(sel);
			const buttonLabel = autoOn && tierLabel ? t("btn.auto") + "·" + tierLabel : t("btn.auto");
			const statsLine = typeof value.statsSummary === "string" && value.statsSummary !== "" ? value.statsSummary : "";
			// 0.4.0: the host writes the button's last decision into the same
			// throttled settings write that carries the stats line, so the tooltip
			// explains WHY this step is at this level without a second channel.
			const decisionLine = typeof value.lastDecision === "string" && value.lastDecision !== "" ? value.lastDecision : "";
			const toggle = () => {
				if (readonly || !safeScope) return;
				remoteSet(safeScope, { autoOn: !autoOn });
			};
			const base = {
				display: "inline-flex",
				alignItems: "center",
				gap: "4px",
				height: "24px",
				padding: "0 10px",
				fontSize: "12px",
				lineHeight: "22px",
				borderRadius: "999px",
				cursor: readonly ? "not-allowed" : "pointer",
				userSelect: "none",
				whiteSpace: "nowrap",
				transition: "background .15s ease, color .15s ease, box-shadow .15s ease, border-color .15s ease",
				fontWeight: autoOn ? 600 : 400
			};
			const style = autoOn
				? { ...base,
					background: "linear-gradient(135deg, #22d3ee 0%, #0ea5e9 100%)",
					color: "#05242b",
					border: "1px solid rgba(34,211,238,.9)",
					boxShadow: "0 0 0 1px rgba(34,211,238,.35), 0 0 10px rgba(34,211,238,.45)" }
				: { ...base,
					background: "transparent",
					color: "var(--dsw-alias-label-tertiary, rgba(128,128,128,.9))",
					border: "1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.4))",
					boxShadow: "none" };
			const titleParts = [unavailable ? t("btn.unavailable") : autoOn ? t("btn.onHint") : t("btn.offHint")];
			if (decisionLine) titleParts.push(t("btn.lastDecision") + " " + decisionLine);
			if (statsLine) titleParts.push(statsLine);
			const scorerLine = typeof value.scorerSummary === "string" && value.scorerSummary !== "" ? value.scorerSummary : "";
			if (scorerLine) titleParts.push(t("btn.scorer") + " " + scorerLine);
			const title = titleParts.join(" | ");
						const scorerReady = typeof value.scorerSummary === "string" && value.scorerSummary.indexOf("minimax") === 0
				|| (typeof value.minimaxApiKey === "string" && value.minimaxApiKey.length > 0);
			const keyTipNeeded = autoOn
				&& !readonly
				&& value.mode === "minimax"
				&& !scorerReady;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: { position: "relative", display: "inline-flex", alignItems: "center" },
				children: [
					keyTipNeeded ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(KeyTipCard, { t, scope: safeScope }) : null,
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						style,
						title,
						"aria-label": "effort-auto-toggle-button",
						"aria-pressed": autoOn ? "true" : "false",
						disabled: readonly,
						onClick: toggle,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: { fontSize: "11px", lineHeight: 1 },
								children: autoOn ? "\u26A1" : "\u25CE"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: buttonLabel })
						]
					})
				]
			});
		}
		//#endregion
		//#region MessageBadge.tsx
		function isAssistantNode(node) {
			if (typeof node !== "object" || node === null) return false;
			return node.kind === "assistant";
		}
		function trajectoryRequestsOf(snapshot) {
			const requests = (snapshot.views?.get?.("trajectory"))?.requests;
			return Array.isArray(requests) ? requests : [];
		}
		function readMeta(node, requests) {
			if (node === void 0) return { model: void 0, effort: void 0, outputTokens: void 0 };
			const usage = typeof node.usage === "object" && node.usage !== null ? node.usage.outputTokens : void 0;
			const request = requests.find((candidate) => candidate.purpose === "assistant" && candidate.turn === node.turn && candidate.step === node.step);
			return {
				model: request?.requestConfig?.model ?? node.requestConfig?.model ?? node.provenance?.model,
				effort: request?.requestConfig?.reasoningEffort ?? node.requestConfig?.reasoningEffort,
				outputTokens: typeof usage === "number" && Number.isFinite(usage) && usage > 0 ? usage : void 0
			};
		}
		function findAssistantByMessageId(snapshot, messageId) {
			return (Array.isArray(snapshot.nodes) ? snapshot.nodes : []).filter(isAssistantNode).find((node) => node.messageId === messageId);
		}
		function readMetaTrajectory(snap, messageId) {
			const nodes = snap && Array.isArray(snap.eventNodes) ? snap.eventNodes : [];
			const node = nodes.filter((n) => n && n.kind === "assistant").find((n) => n.messageId === messageId);
			if (node === void 0) return { model: void 0, effort: void 0, outputTokens: void 0 };
			const turn = typeof node.turn === "number" ? node.turn : void 0;
			const requests = snap && Array.isArray(snap.requests) ? snap.requests : [];
			const request = turn === void 0 ? void 0 : requests.filter((c) => c && c.purpose === "assistant" && c.turn === turn).pop();
			const u = node.usage != null && typeof node.usage === "object" ? node.usage : request && request.usage != null && typeof request.usage === "object" ? request.usage : {};
			const output = typeof u.output === "number" ? u.output : typeof u.outputTokens === "number" ? u.outputTokens : void 0;
			const cfg = node.requestConfig != null && typeof node.requestConfig === "object" ? node.requestConfig : request && request.requestConfig != null && typeof request.requestConfig === "object" ? request.requestConfig : {};
			return {
				model: node.providerMetadata && node.providerMetadata.model || request && request.providerMetadata && request.providerMetadata.model || cfg.model,
				effort: cfg.reasoningEffort || cfg.effort,
				outputTokens: typeof output === "number" && Number.isFinite(output) && output > 0 ? output : void 0
			};
		}
		function formatTokens(tokens) {
			if (tokens >= 1e6) return `${(tokens / 1e6).toFixed(1)}M`;
			if (tokens >= 1e3) return `${(tokens / 1e3).toFixed(1)}k`;
			return String(tokens);
		}
		const badgeStyle = {
			display: "inline-flex",
			alignItems: "center",
			gap: "5px",
			padding: "1px 8px",
			fontSize: "11px",
			lineHeight: "17px",
			borderRadius: "999px",
			border: "1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.4))",
			background: "var(--dsw-alias-bg-field, rgba(128, 128, 128, 0.12))",
			color: "var(--dsw-alias-label-secondary, inherit)",
			cursor: "pointer",
			userSelect: "none",
			whiteSpace: "nowrap",
			maxWidth: "100%",
			overflow: "hidden",
			textOverflow: "ellipsis"
		};
		const separatorStyle = { opacity: .5 };
		function enclosingMessage(element) {
			// Host chat rows are identified by data-chat-anchor-key (dsh-client-ui-chat
			// ChatScroller.anchor); data-chat-flow-kind is only a type discriminator and
			// also matches nested step rows, so closest() by kind can land on a child.
			return element.closest("[data-chat-anchor-key]:not([hidden])");
		}
		function jumpToMessage(event) {
			const current = event && event.currentTarget;
			if (current === null || current === void 0 || typeof current.closest !== "function") return;
			const scroller = current.closest("[data-conversation-scroll]");
			// The badge is hosted by the TurnTailNodeView (data-turn-tail), an independent
			// row rendered AFTER the assistant content - aligning the nearest anchor row
			// lands on the NEXT message. Jump to the head of the whole turn instead,
			// mirroring the host ChatScroller.scrollToTurn(turn) -> align(row, 24, turn).
			const tail = current.closest("[data-turn-tail]");
			const turn = tail !== null && tail !== void 0 ? tail.getAttribute("data-turn-tail") : null;
			if (scroller !== null && scroller !== void 0 && typeof turn === "string" && /^\d+$/.test(turn)) {
				const root = scroller.querySelector('[data-slot="conversation.chat.flow"]') ?? scroller;
				const row = root.querySelector('[data-chat-turn="' + turn + '"]');
				if (row !== null && row !== void 0) {
					const delta = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
					scroller.scrollTop = Math.max(0, scroller.scrollTop + delta - 24);
					return;
				}
			}
			// Fallback chain for other layouts: outermost anchor-key row, then raw scroll.
			let anchorRow = null;
			let node = current;
			while (node !== null && node !== void 0 && typeof node.hasAttribute === "function") {
				if (node.hasAttribute("data-chat-anchor-key")) anchorRow = node;
				node = node.parentElement;
			}
			if (anchorRow === null || anchorRow === void 0) return;
			if (scroller !== null && scroller !== void 0) {
				const delta = anchorRow.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
				scroller.scrollTop = Math.max(0, scroller.scrollTop + delta - 24);
			}
			else if (typeof anchorRow.scrollIntoView === "function") anchorRow.scrollIntoView({ behavior: "smooth", block: "start" });
		}
		function MessageBadge({ t, messageId, useSession, useTrajectory }) {
			let tMeta;
			try { tMeta = typeof useTrajectory === "function" ? useTrajectory((snapshot) => readMetaTrajectory(snapshot, messageId)) : void 0; } catch { tMeta = void 0; }
			let sMeta;
			try { sMeta = typeof useSession === "function" ? useSession((snapshot) => readMeta(findAssistantByMessageId(snapshot, messageId), trajectoryRequestsOf(snapshot))) : void 0; } catch { sMeta = void 0; }
			const meta = tMeta !== void 0 && (tMeta.model !== void 0 || tMeta.outputTokens !== void 0) ? tMeta : sMeta;
			if (meta === void 0 || meta.model === void 0 && meta.outputTokens === void 0) return null;
			const effortLabel = typeof meta.effort === "string" && meta.effort !== "" ? meta.effort : null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				style: badgeStyle,
				title: t("label.clickHint"),
				"aria-label": "effort-auto-toggle-message-badge",
				onClick: jumpToMessage,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: meta.model ?? "\u2014" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: separatorStyle, children: "\u00B7" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: effortLabel ?? t("effort.unknown") }),
					meta.outputTokens !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: separatorStyle, children: "\u00B7" }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [formatTokens(meta.outputTokens), " tok"] })
					] })
				]
			});
		}
		//#endregion
		//#region index.ts
		const inject = ["slots", "locale", "configForms", "remote", "remote.settings"];
		function apply(ctx) {
			ctxRef = ctx;
			ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), "dsh-effort-auto-toggle: dictionaries");
			// 0.1.7: cordis client services are not plain ctx properties unless
			// declared; grab the sessions service through a nested inject (the
			// model-selection precedent) and keep a live reference for the button.
			try {
				ctx.inject(["sessions"], (scope) => {
					sessionsRef = scope && scope.sessions && typeof scope.sessions.binding === "function" ? scope.sessions : null;
				});
			} catch { /* no sessions service here: the button falls back to the plain label */ }
			// 0.2.7 v4: capture the remote.settings RPC service at runtime.
			// inject declarations are hard requirements in cordis (a missing
			// provider would stop this fiber from ever starting on older
			// hosts), so probe dynamically instead: nested injects just stay
			// pending until the service shows up, which is safe everywhere.
			const digRemote = (scope) => {
				if (!scope || typeof scope !== "object") return null;
				const candidates = [scope.settings, scope.remote && scope.remote.settings, scope["remote.settings"]];
				for (const cand of candidates) {
					if (cand && typeof cand.update === "function") return cand;
				}
				if (typeof scope.update === "function") return scope;
				return null;
			};
			try {
				ctx.inject(["remote.settings"], (scope) => {
					remoteSettingsRef = digRemote(scope);
				});
			} catch { /* not present on this host */ }
			try {
				ctx.inject(["remote"], (scope) => {
					const svc = digRemote(scope);
					if (svc && !remoteSettingsRef) remoteSettingsRef = svc;
				});
			} catch { /* not present on this host */ }
			// The composer toggle. `conversation.input.model` is a kind:"single"
			// seat owned by the native model selector — injecting there evicts it.
			// `conversation.input.right` is a kind:"list" slot rendered to the LEFT
			// of the model seat, which is exactly the red-circled spot.
			ctx.slots.inject("conversation.input.right", function* () {
				yield ctx.slots.register({
					name: "conversation.input.right",
					id: "effort-auto-toggle-button",
					order: 10,
					locale: NS,
					inject: (sessionId) => ({ scope: resolveScope(ctx), sessionId, ctx })
				}, AutoToggleButton);
			});
			ctx.slots.inject("conversation.chat.assistant-actions", function* () {
				yield ctx.slots.register({
					name: "conversation.chat.assistant-actions",
					id: "effort-auto-toggle-badge",
					order: 50,
					locale: NS
				}, MessageBadge);
			});
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
