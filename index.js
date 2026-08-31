const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, downloadMediaMessage } = require("@whiskeysockets/baileys");
const P = require("pino");
const fs = require("fs");

const PREFIX = ".";
const OWNER_NUM = "237655618546";
const OWNER_NAME = "The_Sinner⚖️";
const BOT_NAME = "The_Undertaker";

let msgCount = {};
let gamePoints = {};
let activeGame = {};
let usersAllowed = ["237655618546"];
let settings = { antilink: {}, anticall: true, antivoice: {}, antisticker: {}, antiviewonce: true };

if (!fs.existsSync("./db.json")) fs.writeFileSync("./db.json", JSON.stringify({ msgCount: {}, gamePoints: {}, usersAllowed: ["237655618546"] }));
let db = {};
try { db = JSON.parse(fs.readFileSync("./db.json")); } catch(e) { db = {}; }
msgCount = db.msgCount || {};
gamePoints = db.gamePoints || {};
usersAllowed = db.usersAllowed || ["237655618546"];
function saveDB(){ fs.writeFileSync("./db.json", JSON.stringify({ msgCount, gamePoints, usersAllowed })); }

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState("./sessions");
    const sock = makeWASocket({ auth: state, logger: P({ level: "silent" }), browser: [BOT_NAME, "Chrome", "4.0"] });
    sock.ev.on("creds.update", saveCreds);

    if (!sock.authState.creds.registered) {
        setTimeout(async () => {
            try {
                const code = await sock.requestPairingCode(OWNER_NUM);
                console.log("\n==============================");
                console.log("TON CODE: " + code);
                console.log("==============================\n");
            } catch(e){ console.log("Erreur code:", e.message); }
        }, 5000);
    }

    sock.ev.on("connection.update", (u) => {
        if (u.connection === "open") console.log(`✅ ${BOT_NAME} CONNECTE`);
        if (u.connection === "close" && u.lastDisconnect?.error?.output?.statusCode!== DisconnectReason.loggedOut) startBot();
    });

    sock.ev.on("call", async (calls) => {
        if (!settings.anticall) return;
        for (let call of calls) { await sock.rejectCall(call.id, call.from); }
    });

    sock.ev.on("group-participants.update", async (upd) => {
        const jid = upd.id;
        for (let user of upd.participants) {
            if (upd.action === "add") await sock.sendMessage(jid, { text: `Bienvenue @${user.split("@")[0]} dans ${BOT_NAME} 👋`, mentions: [user] });
            if (upd.action === "remove") await sock.sendMessage(jid, { text: `Au revoir @${user.split("@")[0]} 💀`, mentions: [user] });
        }
    });

    sock.ev.on("messages.upsert", async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message) return;
        const jid = msg.key.remoteJid;
        const sender = msg.key.participant || jid;
        const senderNum = sender.split("@")[0];
        msgCount[senderNum] = (msgCount[senderNum] || 0) + 1; saveDB();

        if (settings.antiviewonce && msg.message.viewOnceMessageV2) {
            try {
                let viewOnce = msg.message.viewOnceMessageV2.message;
                let type = Object.keys(viewOnce)[0];
                let media = await downloadMediaMessage(msg, "buffer", {});
                await sock.sendMessage(jid, { text: `👁️‍🗨️ Vue unique de @${senderNum} dévoilée:`, mentions: [sender] });
                if (type === "imageMessage") await sock.sendMessage(jid, { image: media, caption: viewOnce[type].caption || "" });
                if (type === "videoMessage") await sock.sendMessage(jid, { video: media });
            } catch(e){}
        }

        let bodyTxt = msg.message.conversation || msg.message.extendedTextMessage?.text || msg.message.imageMessage?.caption || "";

        if (settings.antilink[jid] && /(https:\/\/|chat.whatsapp.com|wa.me)/i.test(bodyTxt) && senderNum!== OWNER_NUM) {
            await sock.sendMessage(jid, { delete: msg.key });
            return;
        }
        if (settings.antivoice[jid] && msg.message.audioMessage && senderNum!== OWNER_NUM) { await sock.sendMessage(jid, { delete: msg.key }); return; }
        if (settings.antisticker[jid] && msg.message.stickerMessage && senderNum!== OWNER_NUM) { await sock.sendMessage(jid, { delete: msg.key }); return; }

        if (!bodyTxt.startsWith(PREFIX)) {
            if (activeGame[jid] && bodyTxt.toLowerCase().trim() === activeGame[jid]) {
                gamePoints[senderNum] = (gamePoints[senderNum] || 0) + 10; saveDB();
                await sock.sendMessage(jid, { text: `✅ Bravo @${senderNum} +10 pts (Total:${gamePoints[senderNum]})`, mentions: [sender] });
                delete activeGame[jid];
            }
            return;
        }

        if (!usersAllowed.includes(senderNum) && senderNum!== OWNER_NUM) return;

        const args = bodyTxt.slice(1).trim().split(/ +/);
        const cmd = args.shift().toLowerCase();
        const text = args.join(" ");

        if (cmd === "menu") {
            return sock.sendMessage(jid, { text: `╭━ ${BOT_NAME} by ${OWNER_NAME}\n┃.allow/.remove/.ban/.users\n┃.msgcount/.topmsg/.topgame\n┃.antilink/.antivoice/.antisticker on/off\n┃.quizz foot 10 |.sticker |.google |.priere |.hack\n╰━━━` });
        }
        if (cmd === "allow") {
            if (senderNum!== OWNER_NUM) return;
            let num = text.replace(/[^0-9]/g,"");
            if (!usersAllowed.includes(num)) usersAllowed.push(num);
            saveDB(); return sock.sendMessage(jid, { text: `✅ ${num} autorisé` });
        }
        if (["disallow","remove","revoke","ban","retirer"].includes(cmd)) {
            if (senderNum!== OWNER_NUM) return;
            let num = text.replace(/[^0-9]/g,"");
            let mentioned = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
            if (mentioned) num = mentioned.split("@")[0];
            if (num === OWNER_NUM) return;
            usersAllowed = usersAllowed.filter(u => u!== num);
            saveDB(); return sock.sendMessage(jid, { text: `❌ ${num} RETIRÉ` });
        }
        if (cmd === "users") return sock.sendMessage(jid, { text: `Autorisés:\n${usersAllowed.join("\n")}` });
        if (cmd === "msgcount") return sock.sendMessage(jid, { text: `@${senderNum}: ${msgCount[senderNum]} msgs`, mentions: [sender] });
        if (cmd === "topmsg") {
            let s = Object.entries(msgCount).sort((a,b)=>b[1]-a[1]).slice(0,10).map((v,i)=>`${i+1}. ${v[0]} - ${v[1]}`).join("\n");
            return sock.sendMessage(jid, { text: "TOP MSG:\n"+s });
        }
        if (cmd === "topgame") {
            let s = Object.entries(gamePoints).sort((a,b)=>b[1]-a[1]).slice(0,10).map((v,i)=>`${i+1}. ${v[0]} - ${v[1]} pts`).join("\n");
            return sock.sendMessage(jid, { text: "TOP JEU:\n"+s });
        }
        if (cmd === "antilink") { if(text==="on") settings.antilink[jid]=true; else delete settings.antilink[jid]; return sock.sendMessage(jid,{text:`Antilink ${text}`}); }
        if (cmd === "antivoice") { if(text==="on") settings.antivoice[jid]=true; else delete settings.antivoice[jid]; return sock.sendMessage(jid,{text:`Antivoice ${text}`}); }
        if (cmd === "antisticker") { if(text==="on") settings.antisticker[jid]=true; else delete settings.antisticker[jid]; return sock.sendMessage(jid,{text:`Antisticker ${text}`}); }
        if (cmd === "sticker" || cmd === "s") {
            try { const buffer = await downloadMediaMessage(msg, "buffer", {}); return sock.sendMessage(jid, { sticker: buffer }); }
            catch{ return sock.sendMessage(jid, { text: "Réponds à une image avec.sticker" }); }
        }
        if (cmd === "quizz") {
            let theme = args[0] || "foot"; let delay = parseInt(args[1]) || 15;
            const quizz = { foot: { q: "CDM 2022 vainqueur?", a: "argentine" }, anime: { q: "7e Hokage?", a: "naruto" }, math: { q: "12x12", a: "144" } };
            let game = quizz[theme] || quizz["foot"];
            activeGame[jid] = game.a.toLowerCase();
            await sock.sendMessage(jid, { text: `QUIZZ ${theme}: ${game.q}\n${delay}s!` });
            setTimeout(async () => { if (activeGame[jid]) { await sock.sendMessage(jid, { text: `Réponse: ${game.a}` }); delete activeGame[jid]; } }, delay*1000);
        }
        if (cmd === "priere") return sock.sendMessage(jid, { text: `🙏 Prière ${text} pour @${senderNum}`, mentions: [sender] });
        if (cmd === "hack") return sock.sendMessage(jid, { text: `💻 Hack @${text}... 100% (blague)` });
        if (cmd === "google") return sock.sendMessage(jid, { text: `https://www.google.com/search?q=${encodeURIComponent(text)}` });
        if (cmd === "ping") return sock.sendMessage(jid, { text: "Pong!" });
    });
}
startBot();
