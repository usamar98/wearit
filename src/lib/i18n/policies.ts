import type { policies } from "../policies";
import type { Locale } from "./locales";

type Page = (typeof policies)[keyof typeof policies];
type PolicyText =
  | Page["title" | "lead"]
  | Page["sections"][number][number]
  | "How fal handles fitting data"
  | "Gemini API terms";

// Keep long-form content off the global client dictionary. The English
// policy is the source of truth, so a change to any paragraph requires review.
const translations: Record<
  PolicyText,
  Record<Exclude<Locale, "en">, string>
> = {
  "Contact Wear Brief": {
    fr: "Contacter Wear Brief",
    de: "Wear Brief kontaktieren",
    es: "Contactar con Wear Brief",
    it: "Contatta Wear Brief",
  },
  "Wear Brief operates www.wearbrief.com. For help with an account, privacy or a payment, contact team@wearbrief.com. Include your receipt reference for payment questions. Never send a password, full card number or personal photo.":
    {
      fr: "Wear Brief exploite www.wearbrief.com. Pour toute question sur un compte, la confidentialité ou un paiement, écrivez à team@wearbrief.com. Pour un paiement, indiquez la référence de votre reçu. N’envoyez jamais de mot de passe, de numéro de carte complet ni de photo personnelle.",
      de: "Wear Brief betreibt www.wearbrief.com. Bei Fragen zu deinem Konto, zum Datenschutz oder zu einer Zahlung erreichst du uns unter team@wearbrief.com. Gib bei Zahlungsfragen die Nummer deines Belegs an. Sende niemals ein Passwort, eine vollständige Kartennummer oder ein persönliches Foto.",
      es: "Wear Brief gestiona www.wearbrief.com. Si necesitas ayuda con una cuenta, la privacidad o un pago, escribe a team@wearbrief.com. Para consultas sobre pagos, incluye la referencia del recibo. Nunca envíes una contraseña, un número de tarjeta completo ni una foto personal.",
      it: "Wear Brief gestisce www.wearbrief.com. Per ricevere assistenza su un account, sulla privacy o su un pagamento, scrivi a team@wearbrief.com. Per le domande sui pagamenti indica il riferimento della ricevuta. Non inviare mai password, numeri di carta completi o foto personali.",
    },
  "Privacy policy": {
    fr: "Politique de confidentialité",
    de: "Datenschutzerklärung",
    es: "Política de privacidad",
    it: "Informativa sulla privacy",
  },
  "Browse the studio or plan an outfit without an account. Sign in to create and save studio projects.":
    {
      fr: "Explorez le studio ou préparez une tenue sans compte. Connectez-vous pour créer et enregistrer des projets dans le studio.",
      de: "Du kannst das Studio ohne Konto erkunden oder ein Outfit planen. Melde dich an, um Studioprojekte zu erstellen und zu speichern.",
      es: "Explora el estudio o planifica un conjunto sin crear una cuenta. Inicia sesión para crear y guardar proyectos en el estudio.",
      it: "Esplora lo studio o pianifica un outfit senza un account. Accedi per creare e salvare progetti nello studio.",
    },
  "Fashion studio": {
    fr: "Studio de mode",
    de: "Modestudio",
    es: "Estudio de moda",
    it: "Studio di moda",
  },
  "When you add a product, WearBrief uploads your photo or fetches the image from the store page you provide. We store project media, directions, job status and results in Supabase for members of your workspace. When you request generation, we share the selected images and creative directions with fal for processing. Private media uses temporary access links. Contact support to request deletion.":
    {
      fr: "Lorsque vous ajoutez un produit, WearBrief importe votre photo ou récupère l’image sur la page de la boutique que vous indiquez. Nous conservons les médias du projet, les consignes, l’état des tâches et les résultats dans Supabase pour les membres de votre espace de travail. Lorsque vous lancez une génération, nous transmettons les images sélectionnées et les consignes créatives à fal pour traitement. Les liens d’accès aux médias privés sont temporaires. Contactez l’assistance pour demander leur suppression.",
      de: "Wenn du ein Produkt hinzufügst, lädt WearBrief dein Foto hoch oder ruft das Bild von der angegebenen Shopseite ab. Wir speichern Projektmedien, Anweisungen, Auftragsstatus und Ergebnisse für die Mitglieder deines Arbeitsbereichs in Supabase. Wenn du die Erstellung startest, übermitteln wir die ausgewählten Bilder und kreativen Vorgaben zur Verarbeitung an fal. Für private Medien gibt es zeitlich begrenzte Zugangslinks. Wende dich für eine Löschung an den Support.",
      es: "Al añadir un producto, WearBrief sube tu foto u obtiene la imagen de la página de la tienda que indiques. Guardamos los archivos del proyecto, las instrucciones, el estado de las tareas y los resultados en Supabase para los miembros de tu espacio de trabajo. Cuando solicitas una generación, enviamos las imágenes seleccionadas y las indicaciones creativas a fal para su procesamiento. El acceso a los archivos privados se realiza mediante enlaces temporales. Contacta con soporte para solicitar su eliminación.",
      it: "Quando aggiungi un prodotto, WearBrief carica la tua foto o recupera l’immagine dalla pagina del negozio che indichi. Conserviamo in Supabase i file del progetto, le istruzioni, lo stato delle attività e i risultati per i membri del tuo spazio di lavoro. Quando richiedi una generazione, inviamo a fal le immagini selezionate e le indicazioni creative per l’elaborazione. I file privati sono accessibili tramite link temporanei. Contatta l’assistenza per richiederne l’eliminazione.",
    },
  "Your plans and photos": {
    fr: "Vos tenues et vos photos",
    de: "Deine Pläne und Fotos",
    es: "Tus planes y fotos",
    it: "I tuoi piani e le tue foto",
  },
  "Device saves use local browser storage. Remove a look under Saved looks or clear site data. A working copy of a plan can stay in this tab until you close it. If you sign in and save a look, Supabase stores the pieces, preferences, prices and product links for your account. Saved plans exclude uploaded photos.":
    {
      fr: "Les enregistrements sur cet appareil utilisent le stockage local du navigateur. Supprimez une tenue dans « Tenues enregistrées » ou effacez les données du site. Une copie de travail peut rester dans cet onglet jusqu’à sa fermeture. Si vous vous connectez et enregistrez une tenue, Supabase conserve les articles, les préférences, les prix et les liens produits de votre compte. Les photos importées ne sont pas incluses dans les tenues enregistrées.",
      de: "Auf diesem Gerät gespeicherte Looks nutzen den lokalen Browserspeicher. Entferne einen Look unter „Gespeicherte Looks“ oder lösche die Websitedaten. Eine Arbeitskopie des Plans kann bis zum Schließen in diesem Tab verbleiben. Wenn du angemeldet bist und einen Look speicherst, hinterlegt Supabase die Teile, Vorlieben, Preise und Produktlinks für dein Konto. Hochgeladene Fotos sind in gespeicherten Plänen nicht enthalten.",
      es: "Los looks que guardas en este dispositivo utilizan el almacenamiento local del navegador. Elimina un look en «Looks guardados» o borra los datos del sitio. Una copia de trabajo del plan puede permanecer en esta pestaña hasta que la cierres. Si inicias sesión y guardas un look, Supabase almacena las prendas, las preferencias, los precios y los enlaces a productos en tu cuenta. Los planes guardados excluyen las fotos subidas.",
      it: "I look salvati sul dispositivo utilizzano la memoria locale del browser. Elimina un look in “Look salvati” o cancella i dati del sito. Una copia di lavoro del piano può restare in questa scheda finché non la chiudi. Se accedi e salvi un look, Supabase memorizza i capi, le preferenze, i prezzi e i link ai prodotti per il tuo account. I piani salvati escludono le foto caricate.",
    },
  "Outfit planner photo analysis": {
    fr: "Analyse des photos dans le planificateur de tenues",
    de: "Fotoanalyse im Outfitplaner",
    es: "Análisis de fotos en el planificador de conjuntos",
    it: "Analisi delle foto nel pianificatore di outfit",
  },
  "Your chosen inspiration photo stays in this tab unless you consent to analysis. WearBrief sends a resized copy to Google Gemini to describe the clothing and estimate replacement prices. Remove the local reference with the close button or close the tab. WearBrief does not store this upload on its servers. Google applies its own API data retention terms.":
    {
      fr: "Votre photo d’inspiration reste dans cet onglet tant que vous n’acceptez pas son analyse. WearBrief envoie une copie redimensionnée à Google Gemini pour décrire les vêtements et estimer le prix d’articles de remplacement. Supprimez la référence locale avec le bouton de fermeture ou fermez l’onglet. WearBrief ne conserve pas cette photo sur ses serveurs. Google applique ses propres conditions de conservation des données de l’API.",
      de: "Das ausgewählte Inspirationsfoto bleibt in diesem Tab, bis du der Analyse zustimmst. WearBrief sendet eine in der Größe angepasste Kopie an Google Gemini, um die Kleidung zu beschreiben und die Preise für Ersatzartikel zu schätzen. Entferne die lokale Vorlage über die Schließen-Schaltfläche oder schließe den Tab. WearBrief speichert diesen Upload nicht auf eigenen Servern. Für Google gelten die eigenen Aufbewahrungsbedingungen für API-Daten.",
      es: "La foto de inspiración que elijas permanece en esta pestaña hasta que autorices su análisis. WearBrief envía una copia de tamaño ajustado a Google Gemini para describir las prendas y estimar el precio de los artículos de sustitución. Elimina la referencia local con el botón de cierre o cierra la pestaña. WearBrief no guarda esta foto en sus servidores. Google aplica sus propias condiciones de conservación de datos de la API.",
      it: "La foto di ispirazione che scegli rimane in questa scheda finché non acconsenti all’analisi. WearBrief invia una copia ridimensionata a Google Gemini per descrivere i capi e stimare i prezzi degli articoli sostitutivi. Rimuovi il riferimento locale con il pulsante di chiusura o chiudi la scheda. WearBrief non conserva questa foto sui propri server. Google applica le proprie condizioni di conservazione dei dati delle API.",
    },
  "Try-on previews": {
    fr: "Aperçus d’essayage",
    de: "Vorschau der Anprobe",
    es: "Vistas previas de la prueba virtual",
    it: "Anteprime di prova virtuale",
  },
  "With permission, WearBrief sends your portrait and the garment image to fal. WearBrief does not store those images in the Look Pass database. We request that fal exclude input and output from request history and expire hosted media after one hour. Provider logs may follow other schedules. We keep the job identifier and status to deliver your preview. Remove the preview to clear its reference or contact support about deletion.":
    {
      fr: "Avec votre autorisation, WearBrief envoie votre portrait et l’image du vêtement à fal. WearBrief ne conserve pas ces images dans la base de données du Look Pass. Nous demandons à fal d’exclure les données d’entrée et de sortie de l’historique des requêtes et de faire expirer les médias hébergés au bout d’une heure. Les journaux du prestataire peuvent suivre d’autres délais. Nous conservons l’identifiant et le statut de la tâche pour livrer votre aperçu. Supprimez l’aperçu pour effacer sa référence ou contactez l’assistance au sujet de sa suppression.",
      de: "Mit deiner Erlaubnis sendet WearBrief dein Porträt und das Bild des Kleidungsstücks an fal. WearBrief speichert diese Bilder nicht in der Datenbank für den Look Pass. Wir bitten fal, Ein- und Ausgaben vom Anfrageverlauf auszunehmen und gehostete Medien nach einer Stunde ablaufen zu lassen. Für die Protokolle des Anbieters können andere Fristen gelten. Wir speichern Auftragskennung und Status, um deine Vorschau bereitzustellen. Entferne die Vorschau, um den Verweis zu löschen, oder kontaktiere den Support zur Löschung.",
      es: "Con tu permiso, WearBrief envía tu retrato y la imagen de la prenda a fal. WearBrief no almacena esas imágenes en la base de datos de Look Pass. Pedimos a fal que excluya los datos de entrada y salida del historial de solicitudes y que los archivos alojados caduquen al cabo de una hora. Los registros del proveedor pueden tener otros plazos. Guardamos el identificador y el estado de la tarea para entregarte la vista previa. Elimina la vista previa para borrar su referencia o consulta con soporte sobre su eliminación.",
      it: "Con il tuo consenso, WearBrief invia il tuo ritratto e l’immagine del capo a fal. WearBrief non memorizza queste immagini nel database di Look Pass. Chiediamo a fal di escludere i dati in ingresso e in uscita dalla cronologia delle richieste e di far scadere i file ospitati dopo un’ora. I registri del fornitore possono avere tempi di conservazione diversi. Conserviamo l’identificativo e lo stato dell’attività per consegnarti l’anteprima. Rimuovi l’anteprima per cancellarne il riferimento o contatta l’assistenza per l’eliminazione.",
    },
  "Stores and shopping": {
    fr: "Boutiques et achats",
    de: "Shops und Einkäufe",
    es: "Tiendas y compras",
    it: "Negozi e acquisti",
  },
  "Product searches can send clothing descriptions and sizes to DataForSEO or SerpApi. Stores receive your visit when you follow a link and have their own privacy policies.":
    {
      fr: "Les recherches de produits peuvent transmettre les descriptions et les tailles des vêtements à DataForSEO ou à SerpApi. Lorsque vous suivez un lien, vous visitez la boutique concernée, qui applique sa propre politique de confidentialité.",
      de: "Bei Produktsuchen können Kleidungsbeschreibungen und Größen an DataForSEO oder SerpApi gesendet werden. Wenn du einem Link folgst, besuchst du den jeweiligen Shop. Dort gelten dessen eigene Datenschutzbestimmungen.",
      es: "Las búsquedas de productos pueden enviar descripciones y tallas de prendas a DataForSEO o SerpApi. Al seguir un enlace, visitas la tienda correspondiente, que tiene su propia política de privacidad.",
      it: "Le ricerche di prodotti possono inviare descrizioni e taglie dei capi a DataForSEO o SerpApi. Seguendo un link visiti il negozio interessato, che applica la propria informativa sulla privacy.",
    },
  "Accounts and payments": {
    fr: "Comptes et paiements",
    de: "Konten und Zahlungen",
    es: "Cuentas y pagos",
    it: "Account e pagamenti",
  },
  "Supabase manages login and email verification. Google handles Google sign-in and Stripe processes payments. We retain billing references, usage records and order status for account management, support and applicable recordkeeping. Account deletion is available in Settings. Contact us to request access, correction or deletion, including for earlier uploads.":
    {
      fr: "Supabase gère la connexion et la vérification des adresses e-mail. Google gère la connexion via Google et Stripe traite les paiements. Nous conservons les références de facturation, les données d’utilisation et l’état des commandes pour gérer les comptes, fournir une assistance et remplir nos obligations de conservation. Vous pouvez supprimer votre compte dans les paramètres. Pour toute demande d’accès, de rectification ou de suppression, y compris pour des fichiers importés auparavant, contactez l’assistance.",
      de: "Supabase verwaltet die Anmeldung und die Bestätigung von E-Mail-Adressen. Google übernimmt die Google-Anmeldung und Stripe verarbeitet Zahlungen. Wir speichern Abrechnungsreferenzen, Nutzungsdaten und Bestellstatus für die Kontoverwaltung, den Support und geltende Aufbewahrungspflichten. Du kannst dein Konto in den Einstellungen löschen. Für Auskunft, Berichtigung oder Löschung, auch zu früheren Uploads, kontaktiere den Support.",
      es: "Supabase gestiona el inicio de sesión y la verificación del correo electrónico. Google gestiona el acceso con Google y Stripe procesa los pagos. Conservamos las referencias de facturación, los registros de uso y el estado de los pedidos para gestionar las cuentas, prestar asistencia y cumplir las obligaciones aplicables de conservación de registros. Puedes eliminar tu cuenta en Ajustes. Contacta con soporte para solicitar el acceso, la rectificación o la eliminación de datos, incluidos los archivos subidos anteriormente.",
      it: "Supabase gestisce l’accesso e la verifica dell’indirizzo email. Google gestisce l’accesso con Google e Stripe elabora i pagamenti. Conserviamo i riferimenti di fatturazione, i dati di utilizzo e lo stato degli ordini per gestire gli account, fornire assistenza e rispettare gli obblighi di conservazione applicabili. Puoi eliminare il tuo account nelle impostazioni. Per richiedere l’accesso, la rettifica o la cancellazione dei dati, anche per i file caricati in precedenza, contatta l’assistenza.",
    },
  Usage: {
    fr: "Utilisation",
    de: "Nutzung",
    es: "Uso",
    it: "Utilizzo",
  },
  "Session cookies support authentication. We use a daily keyed request identifier for spending limits. Optional usage measurement records a random browser identifier and actions such as saving an outfit or visiting a store. It excludes photos, names and product links.":
    {
      fr: "Les cookies de session permettent l’authentification. Nous utilisons un identifiant de requête calculé chaque jour à l’aide d’une clé pour limiter les dépenses. La mesure facultative de l’utilisation enregistre un identifiant de navigateur aléatoire et des actions comme l’enregistrement d’une tenue ou la visite d’une boutique. Elle exclut les photos, les noms et les liens produits.",
      de: "Sitzungscookies ermöglichen die Authentifizierung. Für Ausgabenlimits verwenden wir eine täglich mit einem Schlüssel berechnete Anfragekennung. Die optionale Nutzungsmessung erfasst eine zufällige Browserkennung und Aktionen wie das Speichern eines Outfits oder den Besuch eines Shops. Fotos, Namen und Produktlinks sind davon ausgenommen.",
      es: "Las cookies de sesión permiten la autenticación. Para limitar el gasto usamos un identificador de solicitud que se calcula cada día mediante una clave. La medición opcional de uso registra un identificador aleatorio del navegador y acciones como guardar un conjunto o visitar una tienda. Se excluyen las fotos, los nombres y los enlaces a productos.",
      it: "I cookie di sessione consentono l’autenticazione. Per i limiti di spesa usiamo un identificativo della richiesta calcolato ogni giorno con una chiave. La misurazione facoltativa dell’utilizzo registra un identificativo casuale del browser e azioni come il salvataggio di un outfit o la visita a un negozio. Sono esclusi foto, nomi e link ai prodotti.",
    },
  "Terms of service": {
    fr: "Conditions d’utilisation",
    de: "Nutzungsbedingungen",
    es: "Condiciones del servicio",
    it: "Termini di servizio",
  },
  "WearBrief helps adults aged 18 and over create fashion photography and video or plan outfits. Use only accounts and images you have permission to use.":
    {
      fr: "WearBrief permet aux adultes de 18 ans et plus de créer des photos et vidéos de mode ou de préparer des tenues. Utilisez uniquement des comptes et des images que vous avez l’autorisation d’utiliser.",
      de: "WearBrief hilft Erwachsenen ab 18 Jahren, Modefotos und Videos zu erstellen oder Outfits zu planen. Verwende nur Konten und Bilder, für die du eine Nutzungserlaubnis hast.",
      es: "WearBrief permite a las personas de 18 años o más crear fotografías y vídeos de moda o planificar conjuntos. Usa solo cuentas e imágenes para las que tengas permiso.",
      it: "WearBrief aiuta le persone di almeno 18 anni a creare foto e video di moda o a pianificare outfit. Utilizza solo account e immagini per cui hai l’autorizzazione.",
    },
  "Studio projects": {
    fr: "Projets du studio",
    de: "Studioprojekte",
    es: "Proyectos del estudio",
    it: "Progetti dello studio",
  },
  "Use product pages and images you have permission to use commercially. Get permission from anyone shown in a model reference. Check generated images and video for accurate product details before publishing. Review the cost shown in the studio before each generation. Studio membership and personal Look Pass purchases are separate.":
    {
      fr: "Utilisez des pages produits et des images dont l’usage commercial vous est autorisé. Demandez l’autorisation de toute personne figurant sur une image de référence de mannequin. Avant publication, vérifiez que les images et vidéos générées reproduisent fidèlement les détails du produit. Consultez le coût affiché dans le studio avant chaque génération. L’abonnement au studio et le Look Pass personnel s’achètent séparément.",
      de: "Verwende nur Produktseiten und Bilder, die du gewerblich nutzen darfst. Hole die Zustimmung aller Personen ein, die auf einer Modelvorlage zu sehen sind. Prüfe vor der Veröffentlichung, ob die erstellten Bilder und Videos die Produktdetails korrekt wiedergeben. Prüfe vor jeder Erstellung die im Studio angezeigten Kosten. Die Studiomitgliedschaft und der persönliche Look Pass werden separat erworben.",
      es: "Utiliza páginas de productos e imágenes que tengas permiso para usar con fines comerciales. Obtén el consentimiento de todas las personas que aparezcan en las imágenes de referencia de modelos. Antes de publicar, revisa que los detalles del producto sean correctos en las imágenes y los vídeos generados. Comprueba el coste indicado en el estudio antes de cada generación. La suscripción al estudio y el Look Pass personal se compran por separado.",
      it: "Usa pagine di prodotti e immagini per le quali hai l’autorizzazione all’uso commerciale. Ottieni il consenso di chiunque compaia in un’immagine di riferimento per un modello. Prima della pubblicazione, verifica che le immagini e i video generati riproducano correttamente i dettagli del prodotto. Controlla il costo indicato nello studio prima di ogni generazione. L’abbonamento allo studio e il Look Pass personale si acquistano separatamente.",
    },
  "Using photos": {
    fr: "Utilisation des photos",
    de: "Fotos verwenden",
    es: "Uso de fotos",
    it: "Uso delle foto",
  },
  "You authorize the processing needed for the features you request. Do not submit nonconsensual images, sexualized transformations or images that misuse someone’s identity.":
    {
      fr: "Vous autorisez les traitements nécessaires aux fonctionnalités demandées. Ne soumettez aucune image sans consentement, transformation sexualisée ou image usurpant l’identité d’autrui.",
      de: "Du erlaubst die Verarbeitung, die für die angeforderten Funktionen erforderlich ist. Reiche keine Bilder ohne Einwilligung, sexualisierten Bearbeitungen oder Bilder ein, die die Identität einer anderen Person missbrauchen.",
      es: "Autorizas el tratamiento necesario para las funciones que solicitas. No envíes imágenes sin consentimiento, transformaciones sexualizadas ni imágenes que hagan un uso indebido de la identidad de otra persona.",
      it: "Autorizzi il trattamento necessario per le funzionalità richieste. Non inviare immagini senza consenso, trasformazioni sessualizzate o immagini che utilizzino impropriamente l’identità altrui.",
    },
  "Prices and fit": {
    fr: "Prix et coupe",
    de: "Preise und Passform",
    es: "Precios y ajuste",
    it: "Prezzi e vestibilità",
  },
  "Sample prices and AI estimates are illustrative. A try-on is a visual approximation. Check the exact size, price, availability, shipping and delivery date with the store. The retailer handles checkout, delivery and returns.":
    {
      fr: "Les exemples de prix et les estimations de l’IA sont indicatifs. Un essayage donne une approximation visuelle. Vérifiez la taille exacte, le prix, la disponibilité, les conditions d’expédition et la date de livraison auprès de la boutique. Le vendeur gère le paiement, la livraison et les retours.",
      de: "Beispielpreise und KI-Schätzungen dienen der Orientierung. Die Anprobe ist eine visuelle Annäherung. Prüfe die genaue Größe, den Preis, die Verfügbarkeit, den Versand und das Lieferdatum beim Shop. Der Händler übernimmt die Zahlungsabwicklung, Lieferung und Rücknahme.",
      es: "Los precios de ejemplo y las estimaciones de la IA son orientativos. Una prueba virtual es una aproximación visual. Confirma con la tienda la talla exacta, el precio, la disponibilidad, el envío y la fecha de entrega. El vendedor gestiona el pago, la entrega y las devoluciones.",
      it: "I prezzi di esempio e le stime dell’IA sono indicativi. La prova virtuale è un’approssimazione visiva. Verifica con il negozio la taglia esatta, il prezzo, la disponibilità, la spedizione e la data di consegna. Il rivenditore gestisce il pagamento, la consegna e i resi.",
    },
  "Look Pass": {
    fr: "Look Pass",
    de: "Look Pass",
    es: "Look Pass",
    it: "Look Pass",
  },
  "A Look Pass is a one-time US$7 purchase for one occasion. It covers two additional outfit options and two supported single-garment previews. Taxes may apply. Clothing is separate. Save your temporary preview before closing it.":
    {
      fr: "Un Look Pass coûte 7 USD en un seul paiement pour une occasion. Il comprend deux options de tenue supplémentaires et deux aperçus d’essayage d’un seul vêtement pris en charge. Des taxes peuvent s’appliquer. Les vêtements sont vendus séparément. Enregistrez votre aperçu temporaire avant de le fermer.",
      de: "Ein Look Pass kostet einmalig 7 US-Dollar für einen Anlass. Er umfasst zwei zusätzliche Outfitvorschläge und zwei Vorschauen für jeweils ein unterstütztes Kleidungsstück. Es können Steuern anfallen. Die Kleidung wird separat gekauft. Speichere die temporäre Vorschau vor dem Schließen.",
      es: "El Look Pass se compra con un pago único de 7 USD para una ocasión. Incluye dos conjuntos adicionales y dos vistas previas de una sola prenda compatible cada una. Pueden aplicarse impuestos. La ropa se compra por separado. Guarda la vista previa temporal antes de cerrarla.",
      it: "Il Look Pass prevede un pagamento unico di 7 USD per un’occasione. Include due outfit aggiuntivi e due anteprime, ciascuna per un solo capo supportato. Potrebbero essere applicate imposte. I capi si acquistano separatamente. Salva l’anteprima temporanea prima di chiuderla.",
    },
  "Existing memberships": {
    fr: "Abonnements existants",
    de: "Bestehende Mitgliedschaften",
    es: "Suscripciones existentes",
    it: "Abbonamenti esistenti",
  },
  "Existing subscriptions renew under their original checkout terms until canceled. Use Billing to review payment history or manage renewal. Previously purchased balances remain separate from Look Pass orders.":
    {
      fr: "Les abonnements existants se renouvellent aux conditions initiales de souscription jusqu’à résiliation. Dans « Facturation », consultez l’historique des paiements ou gérez le renouvellement. Les soldes achetés précédemment restent distincts des commandes de Look Pass.",
      de: "Bestehende Abos verlängern sich bis zur Kündigung zu den ursprünglich beim Kauf vereinbarten Bedingungen. Unter „Abrechnung“ kannst du deinen Zahlungsverlauf einsehen oder die Verlängerung verwalten. Bereits gekauftes Guthaben bleibt von Look-Pass-Bestellungen getrennt.",
      es: "Las suscripciones existentes se renuevan según las condiciones originales de compra hasta que se cancelan. En «Facturación» puedes consultar el historial de pagos o gestionar la renovación. Los saldos adquiridos anteriormente se mantienen separados de los pedidos de Look Pass.",
      it: "Gli abbonamenti esistenti si rinnovano alle condizioni originarie di acquisto fino alla disdetta. In “Fatturazione” puoi consultare la cronologia dei pagamenti o gestire il rinnovo. I saldi acquistati in precedenza restano separati dagli ordini di Look Pass.",
    },
  "Refund policy": {
    fr: "Politique de remboursement",
    de: "Erstattungsbedingungen",
    es: "Política de reembolsos",
    it: "Politica di rimborso",
  },
  "Studio subscriptions renew until canceled. Personal Look Pass payments are one-time charges.":
    {
      fr: "Les abonnements au studio se renouvellent jusqu’à résiliation. Le Look Pass personnel fait l’objet d’un paiement unique.",
      de: "Studioabos verlängern sich bis zur Kündigung. Der persönliche Look Pass wird einmalig bezahlt.",
      es: "Las suscripciones al estudio se renuevan hasta que se cancelan. El Look Pass personal se paga una sola vez.",
      it: "Gli abbonamenti allo studio si rinnovano fino alla disdetta. Il Look Pass personale prevede un pagamento unico.",
    },
  Delivery: {
    fr: "Livraison",
    de: "Bereitstellung",
    es: "Entrega",
    it: "Consegna",
  },
  "After Stripe confirms payment, open your pass under Saved looks. If confirmation is delayed, check there before paying again.":
    {
      fr: "Après confirmation du paiement par Stripe, ouvrez votre pass dans « Tenues enregistrées ». Si la confirmation tarde, consultez cette rubrique avant de payer à nouveau.",
      de: "Öffne deinen Pass unter „Gespeicherte Looks“, sobald Stripe die Zahlung bestätigt hat. Falls sich die Bestätigung verzögert, prüfe dort den Status, bevor du erneut bezahlst.",
      es: "Cuando Stripe confirme el pago, abre tu pase en «Looks guardados». Si se retrasa la confirmación, consulta esa sección antes de volver a pagar.",
      it: "Dopo la conferma del pagamento da parte di Stripe, apri il pass in “Look salvati”. Se la conferma tarda ad arrivare, controlla quella sezione prima di pagare di nuovo.",
    },
  "Preview issues": {
    fr: "Problèmes d’aperçu",
    de: "Probleme mit der Vorschau",
    es: "Problemas con la vista previa",
    it: "Problemi con l’anteprima",
  },
  "Return to the pass to check a pending request. A confirmed failed preview releases its slot for a retry. Download completed images promptly. A deleted or expired delivered image does not restore a slot.":
    {
      fr: "Revenez à votre pass pour vérifier une demande en attente. Si l’échec d’un aperçu est confirmé, vous pouvez réutiliser cet essai. Téléchargez rapidement les images terminées. La suppression ou l’expiration d’une image livrée ne restitue pas d’essai.",
      de: "Kehre zum Pass zurück, um eine ausstehende Anfrage zu prüfen. Bei einem bestätigten Fehlschlag wird der Versuch für eine Wiederholung freigegeben. Lade fertige Bilder zeitnah herunter. Wird ein bereitgestelltes Bild gelöscht oder läuft es ab, erhältst du dadurch keinen Versuch zurück.",
      es: "Vuelve al pase para consultar una solicitud pendiente. Si se confirma que la vista previa ha fallado, recuperas el intento para volver a probarlo. Descarga las imágenes en cuanto estén listas. Si una imagen entregada se elimina o caduca, no recuperas el intento.",
      it: "Torna al pass per controllare una richiesta in sospeso. Se la creazione di un’anteprima risulta fallita, puoi riutilizzare il tentativo. Scarica subito le immagini completate. Se un’immagine consegnata viene eliminata o scade, il tentativo non viene ripristinato.",
    },
  "Requesting help": {
    fr: "Demander de l’aide",
    de: "Hilfe anfordern",
    es: "Solicitar ayuda",
    it: "Richiedere assistenza",
  },
  "If you were charged twice, paid for an undelivered pass or cannot complete a preview after a retry, contact us with your receipt reference and payment date. We review the payment and delivery record and reply by email. This does not limit applicable consumer rights.":
    {
      fr: "Si vous avez été débité deux fois, avez payé un pass non livré ou ne pouvez pas obtenir un aperçu après une nouvelle tentative, indiquez-nous la référence du reçu et la date de paiement. Nous examinons les données de paiement et de livraison et répondons par e-mail. Vos droits de consommateur applicables restent inchangés.",
      de: "Wenn eine Zahlung doppelt abgebucht wurde, ein bezahlter Pass fehlt oder du auch nach einem erneuten Versuch keine Vorschau erhältst, kontaktiere uns mit der Belegnummer und dem Zahlungsdatum. Wir prüfen die Zahlungs- und Bereitstellungsdaten und antworten per E-Mail. Deine geltenden Verbraucherrechte bleiben unberührt.",
      es: "Si te han cobrado dos veces, has pagado un pase que no has recibido o no consigues completar una vista previa tras volver a intentarlo, envíanos la referencia del recibo y la fecha de pago. Revisamos el registro de pago y entrega y respondemos por correo electrónico. Esto no limita los derechos que te corresponden como consumidor.",
      it: "Se hai ricevuto un doppio addebito, hai pagato un pass che non è stato consegnato o non riesci a completare un’anteprima anche dopo un nuovo tentativo, inviaci il riferimento della ricevuta e la data di pagamento. Verifichiamo i dati di pagamento e consegna e rispondiamo via email. I diritti applicabili dei consumatori restano invariati.",
    },
  "Other purchases": {
    fr: "Autres achats",
    de: "Andere Käufe",
    es: "Otras compras",
    it: "Altri acquisti",
  },
  "Cancel recurring memberships through Billing. To request a refund, contact support separately. Retailer orders follow the store’s return and refund policies.":
    {
      fr: "Résiliez les abonnements récurrents dans « Facturation ». Pour demander un remboursement, contactez séparément l’assistance. Les commandes passées auprès des boutiques relèvent de leurs politiques de retour et de remboursement.",
      de: "Kündige laufende Mitgliedschaften unter „Abrechnung“. Für eine Erstattung wende dich separat an den Support. Für Bestellungen bei Händlern gelten die Rückgabe- und Erstattungsbedingungen des jeweiligen Shops.",
      es: "Cancela las suscripciones periódicas en «Facturación». Para solicitar un reembolso, contacta con soporte por separado. A las compras en tiendas se les aplican las políticas de devolución y reembolso de cada tienda.",
      it: "Disdici gli abbonamenti ricorrenti in “Fatturazione”. Per richiedere un rimborso, contatta separatamente l’assistenza. Per gli ordini effettuati presso i rivenditori valgono le politiche di reso e rimborso del rispettivo negozio.",
    },
  "How fal handles fitting data": {
    fr: "Traitement des données d’essayage par fal",
    de: "So verarbeitet fal Anprobedaten",
    es: "Cómo trata fal los datos de las pruebas virtuales",
    it: "Come fal tratta i dati delle prove virtuali",
  },
  "Gemini API terms": {
    fr: "Conditions de l’API Gemini",
    de: "Bedingungen der Gemini API",
    es: "Condiciones de la API de Gemini",
    it: "Termini dell’API Gemini",
  },
};

export function policyText(locale: Locale, text: PolicyText) {
  return locale === "en" ? text : translations[text][locale];
}
