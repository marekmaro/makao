# Asy & Wąsy — gry karciane (PWA)

Makao, Kocia Ekipa vs Psy, Remik i Poker Texas Hold'em w jednej aplikacji. Trzy sposoby gry: z botem, we dwoje na jednym
telefonie albo online ze znajomymi (z czatem przy stole). Poker gra się z botami albo online.

## Co jest w repozytorium

| Plik | Do czego służy |
| --- | --- |
| `index.html` | Cała gra (wygląd + logika) |
| `manifest.webmanifest` | Opis aplikacji dla telefonu: nazwa, ikona, kolory |
| `sw.js` | Service worker — dzięki niemu gra się instaluje i działa bez internetu |
| `icons/` | Ikony aplikacji |
| `tests/engine-test.js` | Testy zasad Makao (`node tests/engine-test.js`) |
| `tests/bots-test.js` | Symulacje botów w Kociej Ekipie (`node tests/bots-test.js`) |
| `tests/rummy-test.js` | Testy Remika: układy, punkty, dokładanie, podmiana jokera, cofanie, tysiące partii botów (`node tests/rummy-test.js`) |
| `tests/poker-test.js` | Testy Pokera: układy, pule boczne, licytacja, szanse, jakość podpowiedzi, turnieje botów (`node tests/poker-test.js`) |
| `tests/browser/` | Testy w przeglądarce (Playwright, równolegle): wszystkie gry do końca, funkcje Makao, profil, gra online z atrapą Firebase, Poker, Remik, układ na ekranie telefonu. Uruchom: `cd tests/browser && npm install && bash run-all.sh` |

## Instalacja na telefonie

**Samo pobranie pliku `index.html` nie wystarczy.** Przeglądarka instaluje aplikację (PWA) tylko ze strony
otwartej pod adresem `https://…`. Plik otwarty z dysku (`file://…`) zadziała jako zwykła strona, ale nie da się
go zainstalować i nie będzie działał offline.

To repozytorium jest gotowe pod GitHub Pages — wystarczy je włączyć:

1. Na GitHubie wejdź w repozytorium → **Settings → Pages**.
2. W „Build and deployment” wybierz **Deploy from a branch**, gałąź `main`, folder `/ (root)` i zapisz.
3. Po około minucie gra jest pod adresem <https://marekmaro.github.io/makao/>.

Potem na telefonie:

- **Android (Chrome, Edge, Samsung Internet):** otwórz adres, w grze stuknij menu ☰ →
  „Zainstaluj aplikację” i potwierdź. Jeśli przycisk nie otwiera okna instalacji:
  menu przeglądarki ⋮ → „Zainstaluj aplikację” / „Dodaj do ekranu głównego”.
- **iPhone / iPad:** otwórz adres w **Safari** → Udostępnij → „Do ekranu początkowego” → Dodaj.

Po instalacji gra otwiera się na pełnym ekranie i działa bez internetu (gra z botem i na jednym telefonie).
Przy pierwszym otwarciu potrzebny jest internet — wtedy pobierają się biblioteki i czcionki.

Inne darmowe hostingi (Netlify Drop, Cloudflare Pages, Firebase Hosting) działają tak samo: wrzucasz
wszystkie pliki z tego repozytorium.

### Aktualizacja gry

Po każdej zmianie plików podbij numer w `sw.js` (`const VERSION = 'paw-deck-v6.9.0'`). Telefony pobiorą
nową wersję przy następnym otwarciu aplikacji z internetem.

## Gra online i czat (Firebase)

Tryb „Ze znajomymi” i czat między telefonami potrzebują serwera, który przekazuje ruchy między graczami.
Gra używa do tego darmowego Firebase. Bez konfiguracji działają tryby „Graj z botem” i „Jeden telefon”,
a przycisk „Ze znajomymi” informuje, że gra online jest niedostępna.

1. Wejdź na <https://console.firebase.google.com> i utwórz projekt (plan darmowy „Spark” wystarcza).
2. **Build → Authentication → Sign-in method:** włącz **Anonymous**.
3. **Build → Firestore Database:** utwórz bazę (tryb produkcyjny) i w zakładce **Rules** wklej:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /artifacts/{appId}/public/data/rooms/{room=**} {
         allow read, write: if request.auth != null;
       }
     }
   }
   ```

4. **Project settings → Your apps → Web app (`</>`):** zarejestruj aplikację i skopiuj obiekt `firebaseConfig`.
5. W `index.html` znajdź linię `const FIREBASE_CONFIG = null;` i wklej tam skopiowany obiekt.
6. **Authentication → Settings → Authorized domains:** dodaj domenę, pod którą działa gra
   (`marekmaro.github.io`).

Klucz `apiKey` z konfiguracji Firebase nie jest tajny — może być w publicznym repozytorium.
Dostęp do danych ograniczają reguły z punktu 3.

## Zasady Makao (domyślne — klasyczne)

Te same zasady opisuje ściąga w aplikacji (budowana z tabeli działań kart) i według nich grają boty oraz podpowiedź.

- **Ruch:** dokładasz kartę w tym samym kolorze albo o tej samej figurze. Nie masz ruchu — dobierasz kartę;
  jeśli pasuje („pierwsza karta ratuje”), możesz ją od razu zagrać, także z kartami, które się z nią łączą.
- **Ciąg w jednym ruchu:** karty tej samej figury (np. A♣ A♥ albo 7♥ 7♠ 7♣) albo sąsiednie figury w tym samym kolorze
  (5♠ 6♠ 7♠ 7♥ 8♥ 8♣ 7♣). Pierwsza musi pasować do stosu, każda kolejna łączy się z poprzednią, ostatnia zostaje na wierzchu.
  Kary i postoje z ciągu się sumują; przy kilku asach albo waletach wybierasz kolor lub figurę raz.
- **2 i 3:** następny gracz dobiera 2 lub 3 karty. Na małą karę odpowiadasz dwójką albo trójką (dowolnego koloru).
- **Króle bitne:** K♥ — 5 kart dobiera następny, K♠ — poprzedni. Na króla bitnego można położyć innego króla bitnego
  albo dwójkę lub trójkę (np. król + dwójka = 7 kart). Króla nie kładzie się na karę z dwójki lub trójki.
- **4:** następny gracz czeka kolejkę; może się obronić własną czwórką (postoje się sumują).
- **Walet:** żąda figury niefunkcyjnej (5–10). Żądanie obowiązuje całą kolejkę, także żądającego;
  zmienić je można tylko innym waletem. Dama w tym czasie nie działa.
- **As:** zmienia kolor. Żądany kolor obowiązuje, dopóki ktoś nie położy karty — kto tylko dobiera, przekazuje żądanie dalej.
  Na żądanie można odpowiedzieć kartą w tym kolorze, innym asem albo damą.
- **Dama:** na wszystko i wszystko na damę — poza karą, postojem i żądaniem waleta.
- **Joker:** może być dowolną kartą (przy zagraniu wybierasz, którą); łączy się w ciągi jak ta karta.
- **MAKAO! i STOP MAKAO!:** gdy zostaje Ci jedna karta, kliknij „MAKAO!” (można tuż przed ruchem). Kto zapomni,
  dobiera 5 kart, gdy rywal kliknie „STOP MAKAO!”. Boty też to robią.
- **Start:** po 5 kart; pierwsza karta na stole jest niefunkcyjna (funkcyjne wracają do talii).
  Talie: 1 na 2–3 graczy, po jednej więcej na każde kolejne 3 osoby, do 10 graczy.
- **Sterowanie:** dotknij kartę; jeśli da się coś dołożyć, pojawia się pasek „Zagraj N kart” — dokładasz kolejne karty
  i zatwierdzasz. Ponowne dotknięcie zaznaczonej karty odznacza ją i karty po niej.

## Kocia Ekipa we dwoje — Pojedynek o myszy

Domyślny tryb dla 2 graczy, wzorowany na zasadach pojedynkowych wariantów gier o budowaniu tuneli:

- Każdy kot ma **własny komin** (start). Nowy tunel musi pasować do sąsiadów i łączyć się z Twoim kominem.
  Tunele obu graczy mogą się spotkać — wtedy korzystają z nich oboje.
- Po prawej leży **5 zakrytych celów**: Złota Mysz (3 pkt), tłusta mysz (2), dwie myszki (po 1) i pusta pułapka.
  Cel zdobywa kot, którego komin jest z nim połączony; przy połączeniu z oboma — ten, kto wykonał ruch.
- W turze: dołóż tunel, zagraj akcję (Złam Pazur, Kocimiętka, Kłębek Chaosu, Mapa Węchu), wymień kartę
  albo — mając złamany pazur — **odrzuć 2 karty**, żeby zdjąć opatrunek.
- Runda kończy się po odkryciu wszystkich celów albo gdy skończą się karty. Mecz to **3 rundy**, wygrywa suma punktów;
  rundy zaczynają na zmianę.

Uproszczenia względem planszowego pierwowzoru: nie ma drzwi i kluczy, trolli, mostów ani złota na kartach tuneli.

## Liczba graczy

W menu, nad przyciskiem „Graj z botem”, wybierasz, ile osób siada do stołu (Ty i boty), osobno dla każdej gry:
Makao i Poker 2–8, Kocia Ekipa i Remik 2–6. Online Makao mieści do 10 osób. Przy większych stołach boty grają szybciej,
żeby nie czekać długo na swoją kolej.

## Statystyki, poziomy botów, tytuły

- **Statystyki** (partie, wygrane, seria, myszy, wynik w każdej grze) zapisują się w przeglądarce po każdej rundzie.
  Partie przy jednym telefonie się nie liczą.
- **Poziom botów** (Łatwy / Normalny / Trudny) w profilu: łatwe boty częściej grają słabiej i przegapiają STOP MAKAO,
  trudne grają najlepiej i szybciej.
- **Tytuły** odblokowują się grą (np. 3 wygrane w Makao, seria 3 wygranych, pojedynek o myszy wygrany).
- **Kolor stołu** zmienia wygląd stołu tylko u Ciebie. Ramki i awatary wybierasz w profilu.
- Wygrana kończy się konfetti i trofeum.

## Dźwięk, historia i kopia zapasowa

- **Muzyka tła** to łagodna pętla generowana w przeglądarce (bez plików audio). Włączasz ją w menu ☰ albo w profilu,
  głośność regulujesz w profilu. Startuje po pierwszym dotknięciu ekranu, bo przeglądarki tak wymagają.
- **Historia partii** zapisuje ostatnie 100 rund: grę, wynik, graczy, powód zakończenia i datę. Ostatnie widać w profilu.
- **Kopia zapasowa:** „Eksportuj do pliku” zapisuje statystyki, historię, ustawienia i profil do pliku JSON.
  „Importuj z pliku” wczytuje go na innym urządzeniu i zastępuje dane obecne.

## Konto Google i synchronizacja

W profilu → **Zaloguj przez Google** statystyki, historia i ustawienia zapisują się w Firestore w dokumencie `users/{uid}`.
Żeby to działało, w Firebase → Firestore → Rules dodaj regułę obok tej dla pokojów (całość powinna wyglądać tak):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /artifacts/{appId}/public/data/rooms/{room=**} {
      allow read, write: if request.auth != null;
    }
    match /users/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

Konto Google musi być włączone w Authentication → Sign-in method → Google.

## Warianty Makao

W „Zasady i warianty” są gotowe warianty: Klasyczne, O miejsca, Turniej na punkty, Drużynowe 2 na 2, Chaos,
Błyskawiczne, Piątka na wszystko, Tarcza damy pik, Po jednej karcie, Bez jokerów i Bez okrzyku MAKAO, a niżej odmiany
z innych krajów. Aktywny wariant wyłącza się drugim dotknięciem. Zasady inne niż klasyczne widać w trakcie gry
jako plakietki na stole (dotknięcie otwiera ściągę).

## Zasady domowe (co robi karta)

W „Zasady i warianty” → **Zasady domowe** każdej figurze (2…A) wybierasz działanie z listy:
zwykła karta, następny bierze 2/3/4/5, poprzedni bierze 5, następny czeka kolejkę, zmiana kierunku,
żądanie figury, zmiana koloru, na wszystko, tarcza, wszyscy biorą po 1, zamiana rąk z następnym, grasz jeszcze raz.
Zmiana dotyczy wszystkich kolorów danej figury. Zasady obowiązują gości przy stole online (ustawia je gospodarz).
Ściąga w oknie zasad buduje się z aktualnej tabeli działań — pokazuje warianty, włączone tryby i Twoje zmiany (oznaczone „własne”).
Podpowiedź 💡, boty i licznik stosu korzystają z tych samych zasad, a wariant „Po jednej karcie” wyłącza ciągi wszędzie.

Kary: na „małą” karę (2–3 karty) odpowiada się tylko małą, na „dużą” (4+ kart) — dowolną kartą z karą.
Gdy w talii i na stosie skończą się karty, gracze pasują; jeśli spasuje cała kolejka, rundę wygrywa
najmniej kart w ręce. Bezpiecznik: po 600 ruchach w rundzie też wygrywa najmniej kart.

## Tryby Makao

- **O miejsca** — po pierwszym zwycięzcy reszta gra dalej o kolejne miejsca.
- **Turniej na punkty** — karty w ręce to punkty karne (2–10 według oczek, figury 10, as 11, joker 20), gra do 100.
- **Drużynowe 2 na 2** — przy 4 graczach partnerzy siedzą naprzeciw; wygrywa cała drużyna.
- **Chaos** — co 5 tur: zmiana kierunku, wszyscy biorą kartę albo każdy podaje kartę dalej.
- **Błyskawiczne** — 10 s na ruch, także w grze z botem.

## Wygląd: Nocny stół i ślady na kartach

Domyślny motyw to **Nocny stół**: grafitowe tło, koralowe akcenty i jasne, papierowe karty.
W profilu (zakładka „Styl”) można wrócić do **Jasnego salonu** (biel i zieleń) i wybrać **koszulkę kart**:
motyw, łapki, kratka, złoty ornament, morska fala albo landrynka.

Karty noszą ślady życia przy kocim stole: zadrapania pazurem, **nadgryzione brzegi** (naprawdę wycięte, z odciskami zębów),
**ośle uszy** (zagięty róg odsłania koszulkę), odciski łapek, zgięcia i małe naderwania. Ślad zależy od konkretnej karty,
więc przez całą partię ta sama karta wygląda tak samo; mniej więcej co piąta karta jest czysta.
Ślady wyłącza przełącznik „Ślady łapek na kartach” w profilu.

## Profil gracza

Profil ma cztery zakładki: **Profil** (nick, motto, awatar, ramka, tytuł, okrzyk po wygranej), **Styl** (motyw,
koszulka kart, ślady, kolor stołu), **Statystyki** (wyniki i historia partii) oraz **Ustawienia** (konto Google, dźwięk,
poziom botów, kopia zapasowa). Na górze widać **poziom gracza** — punkty doświadczenia rosną z każdą partią,
wygraną, złapaną myszą i pojedynkiem. Motto, tytuł i poziom widzą rywale po dotknięciu Twojego miejsca przy stole.

## Odmiany z innych krajów

W „Zasady i warianty” są gotowe odmiany najbliższych krewnych Makao (najpopularniejsze wersje; lokalnie zasady się różnią):

| Odmiana | Karty specjalne | Start |
| --- | --- | --- |
| 🇩🇪 Mau-Mau | 7 — bierze 2 (sumują się), 8 — czeka, walet na wszystko i zmienia kolor | 5 kart |
| 🇺🇸 Crazy Eights | tylko 8 — na wszystko i zmienia kolor; po jednej karcie, bez okrzyku | 7 kart |
| 🇳🇱 Pesten | 2 — bierze 2, 7 — grasz jeszcze raz, 8 — czeka, walet na wszystko + kolor, as zmienia kierunek | 7 kart |
| 🇬🇧 Switch | 2 — bierze 2, 8 — czeka, as na wszystko + kolor, czarny walet — bierze 5, czerwony walet kasuje karę | 7 kart |
| 🇨🇿 Prší | 7 — bierze 2, as — czeka, dama na wszystko + kolor | 4 karty |

Wszystkie grają bez jokerów. Odmianę można dalej zmieniać w „Zasadach domowych”.
Aktywny wariant lub odmianę wyłącza się drugim dotknięciem — jej ustawienia wracają do klasycznych.

## Podgląd stosu i podpowiedź (Makao)

- **Stos:** dotknij stosu na stole, żeby zobaczyć wyrzucone karty od najnowszej oraz licznik, ile kart każdej figury już wyszło
  (np. „3/4” asów). Po przetasowaniu stosu z powrotem do talii licznik zaczyna od nowa.
- **💡 Podpowiedź:** w Twojej turze przycisk zaznacza w ręce najlepszy zestaw kart — najdłuższy ciąg, jaki da się teraz zagrać,
  z jokerami ustawionymi na najlepszą wartość. Wystarczy potwierdzić „Zagraj”, zmienić wybór albo anulować.
  Gdy nic nie pasuje, podpowiedź mówi, czy dobrać, spasować czy przyjąć karę.

## Poker Texas Hold'em

- **Stół:** od 2 do 8 osób. Widać go z góry: Ty siedzisz na dole pośrodku, rywale dookoła, w kolejności licytacji
  (zgodnie z ruchem wskazówek zegara od Twojej lewej ręki). Przy każdym miejscu są żetony, zakład, ostatni ruch
  i znacznik rozdającego (D); kto spasował, jest przygaszony. Po rozdaniu odkryte karty i układy pokazują się przy graczach.
- **Rozgrywka:** każdy dostaje 2 karty, na stół trafia 5 wspólnych (flop 3, turn 1, river 1); liczy się najlepszy
  układ z 5 kart. Licytacja: pas, czekam, sprawdzam, postaw / podbij (gotowe kwoty: min, ½ puli, pula, va banque albo suwak).
  Podbicie musi być co najmniej tak duże jak poprzednie; za małe va banque trzeba dopłacić, ale nie otwiera ono licytacji
  na nowo. Przy va banque powstają pule boczne, remis dzieli pulę, a niesprawdzona nadwyżka zakładu wraca do gracza.
- **Va banque:** gdy nikt już nie może licytować, karty idą na stół, a kolejne karty wspólne odkrywają się po jednej —
  przy każdym graczu widać na żywo jego dokładną szansę wygranej.
- **Tryby** (w „Zasady” przy Pokerze): **Turniej do ostatniego** — 500–5000 żetonów na start, ciemne rosną co 10, 6
  albo 3 rozdania, kto straci żetony, odpada i widzi swoje miejsce; wynik trafia do statystyk (tytuł „Rekin Pokera” za 3 wygrane).
  **Gra ciągła** — stałe ciemne 10/20, bankrut dostaje nowe żetony, a po rozdaniu można zakończyć i zobaczyć bilans.
  Tam też wybierasz czas na ruch online.
- **Pomocnik** (widzi go tylko gracz, można go wyłączyć): obok kart szansa wygranej i cena sprawdzenia, przy przyciskach
  sugerowany ruch z uzasadnieniem (💡), a po rozwinięciu outy i szanse na każdy układ. Szansa pochodzi z symulacji,
  która bierze pod uwagę jawne ruchy rywali: kto mocno podbija, ma zwykle lepsze karty, kto czeka — słabsze.
  Kart rywali pomocnik nie zna. Pomiar na tysiącach turniejów z 3 botami (25% to przypadek): kto zawsze słucha pomocnika,
  wygrywa ok. 60% z łatwymi, 30% z normalnymi i 26% z trudnymi botami.
- **Powtórka rozdania (↺):** po rozdaniu, w trakcie następnego i po końcu gry można obejrzeć ostatnie 30 rozdań przy tym stole
  krok po kroku: przyciskami, przesunięciem palca, osią na dole albo samo z siebie („Odtwórz”). Każdy Twój ruch dostaje ocenę
  (✔ dobry, ≈ do dyskusji, ✖ błąd) z szansą, ceną i radą pomocnika. Ocena patrzy na to, co było widać w chwili ruchu, nie na wynik;
  za błąd uznaje decyzję, która średnio kosztuje co najmniej pół dużej ciemnej. Z botami gra czeka, aż skończysz, i można odkryć karty rywali.
  Online stół gra dalej (powtórka przypomina o Twoim ruchu), a kart, których nikt nie pokazał, w powtórce nie ma.
- **Boty:** Trudny gra tą samą logiką co pomocnik (plus blefy), Normalny mniej dokładnie, Łatwy nie zwraca uwagi na zakłady rywali.
  Gdy spasujesz, boty dogrywają rozdanie szybciej.
- **Online:** gospodarz zakłada stół, goście dołączają kodem, można dosadzić boty. Po upływie czasu na ruch (domyślnie 30 s)
  gracz czeka albo pasuje automatycznie, także gdy zamknął aplikację. Kolejne rozdanie startuje samo po kilku sekundach.
  Na jednym telefonie Pokera nie ma — rywale widzieliby karty.

## Remik Klubowy

- **Tura:** dobierasz kartę z talii albo wierzchnią ze stosu, wykładasz, ile chcesz, i odrzucasz jedną kartę.
  Karty wziętej ze stosu nie można odrzucić w tej samej turze (chyba że to ostatnia karta w ręce).
- **Układy:** grupa (3–4 takie same figury w różnych kolorach) i sekwens (co najmniej 3 kolejne karty w kolorze).
  As stoi przed dwójką albo po królu, nigdy w środku. Joker zastępuje brakującą kartę; musi ich być mniej niż zwykłych kart.
- **Otwarcie:** pierwsze wyłożenie musi mieć 51 punktów, licząc razem wszystkie układy wyłożone naraz, a wśród nich
  musi być sekwens bez jokera (czysty).
- **Po otwarciu** dokładasz karty do każdego układu na stole, także cudzego: zaznacz kartę i dotknij zielonego układu.
- **Podmiana jokera:** kładziesz kartę, którą joker zastępuje, i zabierasz jokera. Musi wrócić na stół w tej samej turze.
- **Cofnij** przywraca rękę i stół sprzed wyłożeń w tej turze (do chwili odrzucenia karty).
- **Punkty:** 2–10 według oczek, walet, dama i król po 10, as 11 (w sekwensie A-2-3 tylko 1), joker w układzie tyle, co karta,
  którą zastępuje, a w ręce na koniec 25. Otwarcie i wyjście w tej samej turze samymi własnymi układami
  („Remik z ręki”) podwaja punkty rywali.
- **Koniec:** wygrywa, kto pierwszy pozbędzie się kart. Gdy talia skończy się drugi raz, wygrywa najmniej punktów w ręce.
- **Ustawienia** (w „Zasady” przy Remiku): gotowe zestawy **Klasyczny 51** (13 kart, otwarcie 51 z sekwensem
  bez jokera, domyślny) i **Szybki** (10 kart, otwarcie 30 dowolnymi układami) albo własne: próg otwarcia, czysty sekwens, liczba kart, jedna runda lub mecz do 100 / 200
  punktów karnych, czas na ruch online (domyślnie 60 s).
- **Pomoc:** sortowanie „Układy” stawia gotowe układy na początku ręki (zielona kreska), licznik pokazuje, ile punktów brakuje
  do otwarcia, a 💡 zaznacza najlepszy ruch i mówi dlaczego. Podpowiedź widzi tylko Twoją rękę i odkryte karty.
  Pomiar na tysiącach partii z 3 botami (25% to przypadek): kto zawsze słucha podpowiedzi, wygrywa ok. 43% z łatwymi
  i 30% z normalnymi botami, a z trudnymi po równo, bo grają tą samą logiką. W Remiku dużo zależy od kart.

## Znane ograniczenia

- Kocia Ekipa, wariant „Kot kontra Chytry Pies” (do wyboru zamiast Pojedynku) sprzyja psu: bot-kot wygrywa
  ok. 1 na 3 partie z botem-psem.
- Gra online ufa graczom: cały stan stołu (także karty rywali) jest w jednym dokumencie Firestore.
  Do gry ze znajomymi to wystarcza; do gry z obcymi potrzebny byłby serwer rozstrzygający ruchy.
- Dwa ruchy wysłane w tej samej chwili z dwóch telefonów — wygrywa późniejszy zapis.
- Biblioteki (React, Tailwind, Babel) ładują się z CDN i są kompilowane w przeglądarce, więc pierwszy start
  trwa 1–3 s. Przyspieszyłby to krok budowania (np. Vite), kosztem jednego pliku `index.html`.
