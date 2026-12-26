import type { Catalog } from './index';

const catalog: Catalog = {
  de: {
    Swipe: 'Swipe',
    'Kiminle konuşmak istersin?': 'Mit wem möchtest du sprechen?',
    'Konuşmaya hazır': 'Bereit zum Reden',
    Ara: 'Anrufen',
    Geç: 'Weiter',
    '{name}: sağ ok arar, sol ok geçer':
      '{name}: Pfeil rechts ruft an, Pfeil links geht zur nächsten Person',
    'Sağa kaydır: ara · Sola kaydır: geç': 'Nach rechts: anrufen · Nach links: weiter',
    'Bu ekran açıkken sen de hazır görünürsün ve aranabilirsin.':
      'Solange diese Seite offen ist, bist auch du als bereit sichtbar und kannst angerufen werden.',
    'Şu an hazır başka kimse yok.': 'Gerade ist sonst niemand bereit.',
    'Bu ekran açık kaldıkça yeni gelenler burada belirir.':
      'Solange diese Seite offen ist, erscheinen neue Personen hier.',
    'Geçtiklerimi yeniden göster': 'Übersprungene wieder zeigen',
    'Görüşme başlamadı. Sıradaki kişiye geçebilirsin.':
      'Kein Gespräch zustande gekommen. Weiter zur nächsten Person.',
    'Yanıt bekleniyor.': 'Warten auf Antwort.',
    'Biri seninle konuşmak istiyor.': 'Jemand möchte mit dir sprechen.',
    'Swipe nasıl çalışır?': 'Wie funktioniert Swipe?',
    'Swipe ekranında yalnız o an konuşmaya hazır kişiler çıkar. Sağa kaydırırsan aranır, sola kaydırırsan aranmaz. Görüşme, karşı taraf kabul edince başlar. Bu ekran açıkken sen de başkalarına görünürsün.':
      'Swipe zeigt nur Personen, die gerade bereit zum Reden sind. Nach rechts wischen ruft an, nach links nicht. Das Gespräch beginnt, sobald die andere Person annimmt. Solange die Seite offen ist, bist auch du für andere sichtbar.',
  },
  en: {
    Swipe: 'Swipe',
    'Kiminle konuşmak istersin?': 'Who would you like to talk to?',
    'Konuşmaya hazır': 'Ready to talk',
    Ara: 'Call',
    Geç: 'Pass',
    '{name}: sağ ok arar, sol ok geçer': '{name}: right arrow calls, left arrow passes',
    'Sağa kaydır: ara · Sola kaydır: geç': 'Swipe right: call · Swipe left: pass',
    'Bu ekran açıkken sen de hazır görünürsün ve aranabilirsin.':
      'While this screen is open, you also appear as ready and can be called.',
    'Şu an hazır başka kimse yok.': 'No one else is ready right now.',
    'Bu ekran açık kaldıkça yeni gelenler burada belirir.':
      'New people appear here while this screen stays open.',
    'Geçtiklerimi yeniden göster': 'Show the ones I passed',
    'Görüşme başlamadı. Sıradaki kişiye geçebilirsin.':
      'The call didn’t start. You can move on to the next person.',
    'Yanıt bekleniyor.': 'Waiting for an answer.',
    'Biri seninle konuşmak istiyor.': 'Someone wants to talk to you.',
    'Swipe nasıl çalışır?': 'How does Swipe work?',
    'Swipe ekranında yalnız o an konuşmaya hazır kişiler çıkar. Sağa kaydırırsan aranır, sola kaydırırsan aranmaz. Görüşme, karşı taraf kabul edince başlar. Bu ekran açıkken sen de başkalarına görünürsün.':
      'Swipe only shows people who are ready to talk right now. Swiping right calls them, swiping left does not. The call starts once they accept. While the screen is open, others can see you too.',
  },
};
export default catalog;
