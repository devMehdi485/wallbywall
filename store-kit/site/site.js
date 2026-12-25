import { App } from "./js/page.js";
import { Assistant } from "./lib/ui/assistant.js";

App.assistant = new Assistant({
  lang: () => App.lang,
  greeting: (lang) => (lang === "fr" ? "Bonjour. Dites-moi ce qu'il vous faut et je donne le prix et le stock." : "Hello. Tell me what you need and I will give the price and the stock."),
  dialogs: { reserve_materials: (args, lang) => App.dialog(args, lang) },
});
App.onLang.push(() => App.assistant.refresh());
App.start();
await App.assistant.start();
