# Asy & Wąsy — gry karciane (PWA)

Makao, Kocia Ekipa vs Psy i Remik w jednej aplikacji. Trzy sposoby gry: z botem, we dwoje na jednym
telefonie albo online ze znajomymi (z czatem przy stole).

## Co jest w repozytorium

| Plik | Do czego służy |
| --- | --- |
| `index.html` | Cała gra (wygląd + logika) |
| `manifest.webmanifest` | Opis aplikacji dla telefonu: nazwa, ikona, kolory |
| `sw.js` | Service worker — dzięki niemu gra się instaluje i działa bez internetu |
| `icons/` | Ikony aplikacji |
| `tests/engine-test.js` | Testy zasad Makao (`node tests/engine-test.js`) |
| `tests/bots-test.js` | Symulacje botów w Kociej Ekipie i Remiku (`node tests/bots-test.js`) |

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

Po każdej zmianie plików podbij numer w `sw.js` (`const VERSION = 'paw-deck-v6.4.0'`). Telefony pobiorą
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

- Dokładasz kartę w tym samym kolorze albo o tej samej figurze. Nie masz ruchu — dobierasz kartę;
  jeśli pasuje, możesz ją od razu zagrać.
- **Kilka kart naraz:** karty tej samej figury (np. 7♥ i 7♠) można położyć w jednym ruchu. Pierwsza musi
  pasować do stosu, ostatnia zostaje na wierzchu; kary i postoje się sumują.
- **2 i 3:** następny gracz dobiera 2 lub 3 karty. Karę można przebić własną 2, 3 lub królem bojowym
  (dowolnego koloru) — kary się sumują. Króla bojowego przebija tylko król bojowy.
- **4:** następny gracz czeka kolejkę; może przebić własną czwórką.
- **Walet:** żąda figury 5–10. Żądanie obowiązuje wszystkich przez jedną kolejkę, także żądającego.
- **As:** zmienia kolor.
- **Król kier:** następny gracz dobiera 5 kart. **Król pik:** 5 kart dobiera poprzedni gracz.
- **Dama:** na wszystko i wszystko na damę (poza karą, postojem i żądaniem waleta).
- **MAKAO! i STOP MAKAO!:** z jedną kartą trzeba kliknąć „MAKAO!” (można to zapowiedzieć tuż przed ruchem).
  Kto zapomni, dobiera 5 kart, gdy rywal kliknie „STOP MAKAO!”. Boty też to robią — po ok. 2,5 sekundy.
- Talia: 52 karty, od 4 graczy dwie talie. Na start 5 kart.

Warianty do włączenia w „Zasady i warianty”: tarcza damy pik, jokery, 7 kart na start, limit czasu na ruch
(online), wyłączenie dowolnej z reguł powyżej.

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

## Zasady Makao (wersja obecna)

- **Ciąg kart w jednym ruchu:** karty tej samej figury (np. 7♥ 7♠ 7♣) albo sąsiednie figury w tym samym kolorze
  (5♠ 6♠ 7♠ 7♥ 8♥ 8♣ 7♣). Pierwsza musi pasować do stołu, kolejne łączą się z poprzednią.
- **Joker:** może być dowolną kartą. Przy zagraniu wybierasz wartość spośród tych, które da się zagrać.
- **Obrona przed karą:** dwójka i trójka przebijają się nawzajem w dowolnym kolorze. Króla bitnego przebija król
  bitny, na króla można też położyć dwójkę lub trójkę. Kary się sumują.
- **Król pik** odsyła karę do poprzedniego gracza, **król kier** do następnego.
- **Walet** żąda figury na całą kolejkę (także dla gracza, który go zagrał), **as** żąda koloru tylko na następną turę.
- **Po dobraniu** pasującą kartę można od razu zagrać, także z kartami, które się z nią łączą.
- **MAKAO:** kiedy zostaje Ci jedna karta, kliknij „MAKAO!”. Jeśli zapomnisz, rywal może powiedzieć „STOP MAKAO” i dobierasz 5 kart.
- **Start:** pierwsza karta jest niefunkcyjna; funkcyjne odkryte przy starcie wracają do talii.
- **Talie:** 1 na 2–3 graczy, po jednej więcej na każde kolejne 3 osoby. Stół mieści do 10 graczy.
- **Sterowanie:** kliknij kartę, dołóż kolejne (pasek „Zagraj”), albo dwa razy kliknij kartę, żeby zagrać samą ją.

## Warianty Makao

W ściądze zasad (przycisk „Zasady i warianty”) są gotowe warianty: Klasyczne, Piątka na wszystko, Tarcza damy pik,
Po jednej karcie, Bez jokerów, Szybka gra (15 s na ruch online) i Bez okrzyku MAKAO. Każdy wariant ustawia zestaw reguł,
a ręczne przełączniki można dalej zmieniać.

## Zasady domowe (co robi karta)

W „Zasady i warianty” → **Zasady domowe** każdej figurze (2…A) wybierasz działanie z listy:
zwykła karta, następny bierze 2/3/4/5, poprzedni bierze 5, następny czeka kolejkę, zmiana kierunku,
żądanie figury, zmiana koloru, na wszystko, tarcza, wszyscy biorą po 1, zamiana rąk z następnym, grasz jeszcze raz.
Zmiana dotyczy wszystkich kolorów danej figury. Zasady obowiązują gości przy stole online (ustawia je gospodarz).
Ściąga w oknie zasad buduje się z aktualnej tabeli działań — pokazuje warianty, włączone tryby i Twoje zmiany (oznaczone „własne”).
Podpowiedź 💡, boty i licznik stosu korzystają z tych samych zasad, a wariant „Po jednej karcie” wyłącza ciągi wszędzie.

Kary: „małe” (2–3 karty) można przebić każdą kartą z karą, „duże” (4+) tylko inną dużą.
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

## Znane ograniczenia

- Remik jest uproszczony: pierwsze wyłożenie to jeden układ za min. 30 pkt, nie ma dokładania kart do
  wyłożonych układów ani podmiany jokerów. Gdy talia skończy się drugi raz, rundę wygrywa gracz
  z najmniejszą liczbą punktów w ręce.
- Kocia Ekipa, wariant „Kot kontra Chytry Pies” (do wyboru zamiast Pojedynku) sprzyja psu: bot-kot wygrywa
  ok. 1 na 3 partie z botem-psem.

- Gra online ufa graczom: cały stan stołu (także karty rywali) jest w jednym dokumencie Firestore.
  Do gry ze znajomymi to wystarcza; do gry z obcymi potrzebny byłby serwer rozstrzygający ruchy.
- Dwa ruchy wysłane w tej samej chwili z dwóch telefonów — wygrywa późniejszy zapis.
- Biblioteki (React, Tailwind, Babel) ładują się z CDN i są kompilowane w przeglądarce, więc pierwszy start
  trwa 1–3 s. Przyspieszyłby to krok budowania (np. Vite), kosztem jednego pliku `index.html`.
