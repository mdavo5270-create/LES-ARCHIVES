import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seed LES ARCHIVES...");

  // Admin
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword || adminPassword.length < 12 || adminPassword.startsWith("change-me")) {
    throw new Error(
      "ADMIN_PASSWORD doit être défini (12 caractères minimum, valeur d'exemple interdite) avant de lancer le seed."
    );
  }
  const adminHash = await bcrypt.hash(adminPassword, 12);
  const admin = await prisma.user.upsert({
    where: { phone: process.env.ADMIN_PHONE || "+22997000000" },
    // Un seed relancé ne doit JAMAIS réinitialiser le mot de passe ni le 2FA d'un admin existant.
    update: {},
    create: {
      identifier: "ARC0000001",
      firstName: "Admin",
      lastName: "Archives",
      phone: process.env.ADMIN_PHONE || "+22997000000",
      passwordHash: adminHash,
      role: "ADMIN",
      adminRole: "SUPER_ADMIN",
      credits: 0,
    },
  });
  console.log("Admin créé:", admin.identifier);

  // Paramètres par défaut
  const defaultSettings = [
    { key: "fcfa_per_credit", value: 100 },
    { key: "temporary_access_hours", value: 24 },
    { key: "allow_custom_recharge", value: true },
    {
      key: "payment_instructions",
      value: {
        provider: "MTN Mobile Money / Moov Money / Celtiis Cash",
        accountNumber: "+229 97 00 00 00",
        accountName: "LES ARCHIVES",
        instructions:
          "Effectuez le dépôt Mobile Money du montant exact du pack choisi, puis indiquez la référence de transaction ou joignez votre capture de paiement.",
      },
    },
  ];

  for (const s of defaultSettings) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: {},
      create: { key: s.key, value: s.value },
    });
  }

  // Packages de crédits
  const packages = [
    { amountFcfa: 1000, credits: 10, order: 1 },
    { amountFcfa: 5000, credits: 50, order: 2 },
    { amountFcfa: 10000, credits: 100, order: 3 },
    { amountFcfa: 20000, credits: 200, order: 4 },
    { amountFcfa: 50000, credits: 500, order: 5 },
  ];
  for (const pkg of packages) {
    await prisma.creditPackage.upsert({
      where: { id: `pkg-${pkg.amountFcfa}` },
      update: pkg,
      create: { id: `pkg-${pkg.amountFcfa}`, ...pkg, isActive: true },
    });
  }
  console.log("Packages crédits OK");

  // Catégories
  const catRecusBancaires = await prisma.category.upsert({
    where: { slug: "recus-bancaires" },
    update: {},
    create: {
      id: "cat-recus-bancaires",
      name: "Reçus Bancaires & Tickets",
      slug: "recus-bancaires",
      description: "Reçus bancaires thermiques 80 mm, bordereaux et tickets ATM",
      order: 0,
    },
  });
  const catContrat = await prisma.category.upsert({
    where: { slug: "contrats" },
    update: {},
    create: {
      name: "Contrats",
      slug: "contrats",
      description: "Contrats de location, travail, prestation...",
      order: 1,
    },
  });
  const catQuittance = await prisma.category.upsert({
    where: { slug: "quittances" },
    update: {},
    create: {
      name: "Quittances",
      slug: "quittances",
      description: "Quittances de loyer et reçus de paiement",
      order: 2,
    },
  });
  const catAttestation = await prisma.category.upsert({
    where: { slug: "attestations" },
    update: {},
    create: {
      name: "Attestations",
      slug: "attestations",
      description: "Attestations diverses (travail, stage, résidence)",
      order: 3,
    },
  });
  const catCommerce = await prisma.category.upsert({
    where: { slug: "factures-devis" },
    update: {},
    create: {
      name: "Factures & Devis",
      slug: "factures-devis",
      description: "Factures commerciales, devis et bons de commande",
      order: 4,
    },
  });

  // Templates exemples
  await prisma.template.upsert({
    where: { slug: "recu-bancaire-bcp" },
    update: {},
    create: {
      id: "tpl-recu-bcp",
      name: "Reçu Bancaire BCP (Ticket 80 mm)",
      slug: "recu-bancaire-bcp",
      description:
        "Reçu thermique BCP 40 colonnes au format exact 80 mm (Courier) pour virement CTA. AHORROS S/ NRO, carte masquée, ARQC et séquence VISA CHIP.",
      keywords: "bcp banque recu ticket thermique 80mm virement transfert soles viabcp arqc",
      categoryId: catRecusBancaires.id,
      imageUrl: "/templates/bcp-recu.svg",
      originalFileKey: "templates/recu-bcp-80mm.pdf",
      temporaryPrice: 15,
      temporaryMaxGenerations: 2,
      pack2Price: 75,
      pack2MaxGenerations: 10,
      permanentPrice: 200,
      isPublished: true,
      isVisible: true,
      order: 0,
      fields: [
        { key: "date", label: "Date de l'opération (AAAA-MM-JJ)", type: "date", required: true, defaultValue: "2026-11-27", placeholder: "2026-11-27" },
        { key: "time", label: "Heure (HH:MM:SS)", type: "text", required: true, defaultValue: "12:10:13", placeholder: "12:10:13" },
        { key: "terminal", label: "Code terminal / caisse", type: "text", required: true, defaultValue: "C194504", placeholder: "C194504" },
        { key: "operation", label: "Numéro d'opération (OPE.)", type: "text", required: true, defaultValue: "3092", placeholder: "3092" },
        { key: "card", label: "Numéro de carte (6 premiers + 4 derniers)", type: "text", required: true, defaultValue: "455788++++++8208", placeholder: "455788++++++8208" },
        { key: "account1", label: "Compte source (CTA. AHORROS S/ NRO)", type: "text", required: true, defaultValue: "19415039827043", placeholder: "19415039827043" },
        { key: "account2", label: "Compte destinataire (CTA. AHORROS S/ NRO)", type: "text", required: true, defaultValue: "19470246384041", placeholder: "19470246384041" },
        { key: "amount", label: "Montant (S/)", type: "number", required: true, defaultValue: "1000", placeholder: "1000" },
        { key: "beneficiary", label: "Client / Bénéficiaire", type: "text", required: true, defaultValue: "ALCANTARA ZEGARRA JOSE LUIS", placeholder: "ALCANTARA ZEGARRA JOSE LUIS" },
        { key: "sequence", label: "Séquence (9 chiffres)", type: "text", required: true, defaultValue: "000031010", placeholder: "000031010" },
        { key: "arqc", label: "Code ARQC (16 hex)", type: "text", required: true, defaultValue: "339510366B6BFA17", placeholder: "339510366B6BFA17" },
      ],
      layout: {
        renderer: "bcp-ticket",
        headerTitle: "RECU BANCAIRE BCP — TICKET THERMIQUE 80 MM",
        headerSubtitle: "Format 40 colonnes · Red de Cajeros Automaticos BCP",
        referencePrefix: "BCP",
        footerText: "RED DE CAJEROS AUTOMATICOS BCP",
        showSignature: false,
        allowCustomClauses: false,
      },
    },
  });

  await prisma.template.upsert({
    where: { slug: "recu-western-union" },
    update: {},
    create: {
      id: "tpl-recu-wu",
      name: "Reçu Western Union (Ticket 80 mm)",
      slug: "recu-western-union",
      description:
        "Reçu thermique Western Union 80 mm bilingue anglais/espagnol avec MTCN, My WU, calcul automatique du total et signatures — PDF final sans filigrane.",
      keywords: "western union wu recu transfert argent mtcn ticket thermique 80mm",
      categoryId: catRecusBancaires.id,
      imageUrl: "/templates/wu-recu.svg",
      originalFileKey: "templates/recu-wu-80mm.pdf",
      temporaryPrice: 15,
      temporaryMaxGenerations: 2,
      pack2Price: 75,
      pack2MaxGenerations: 10,
      permanentPrice: 200,
      isPublished: true,
      isVisible: true,
      order: 1,
      fields: [
        { key: "mtcn", label: "MTCN (10 chiffres)", type: "text", required: true, defaultValue: "123-456-7890", placeholder: "XXX-XXX-XXXX" },
        { key: "myWu", label: "My WU® (9 chiffres)", type: "text", required: false, defaultValue: "123456789", placeholder: "123456789" },
        { key: "points", label: "Total Points", type: "number", required: false, defaultValue: "0", placeholder: "0" },
        { key: "agentName", label: "Nom de l'agence", type: "text", required: true, defaultValue: "PAYOMATIC CORP", placeholder: "PAYOMATIC CORP" },
        { key: "agentStreet", label: "Rue de l'agence", type: "text", required: true, defaultValue: "9726 SEAVIEW AVE", placeholder: "9726 SEAVIEW AVE" },
        { key: "agentCity", label: "Ville / Pays de l'agence", type: "text", required: true, defaultValue: "BROOKLYN, NY 11236 USA", placeholder: "BROOKLYN, NY 11236 USA" },
        {
          key: "payMethod",
          label: "Mode de paiement",
          type: "select",
          required: true,
          defaultValue: "Cash|Dinero en efectivo",
          options: ["Cash|Dinero en efectivo", "Debit Card|Tarjeta de debito", "Credit Card|Tarjeta de credito"],
        },
        { key: "operatorId", label: "Operator ID (4 chiffres)", type: "text", required: true, defaultValue: "1024", placeholder: "1024" },
        { key: "txnDate", label: "Date de transaction (AAAA-MM-JJ)", type: "date", required: true, defaultValue: "2026-12-03", placeholder: "2026-12-03" },
        { key: "txnTime", label: "Heure (HH:MM)", type: "text", required: true, defaultValue: "12:30", placeholder: "12:30" },
        { key: "timezone", label: "Fuseau horaire (3 lettres)", type: "text", required: true, defaultValue: "EST", placeholder: "EST" },
        { key: "senderName", label: "Nom de l'expéditeur", type: "text", required: true, defaultValue: "JOHN DOE", placeholder: "PRENOM NOM" },
        { key: "senderAddress", label: "Adresse de l'expéditeur", type: "text", required: true, defaultValue: "120 MAIN ST, BROOKLYN, NY 11236", placeholder: "NUMERO RUE, VILLE, ETAT CODE" },
        { key: "senderPhone", label: "Téléphone de l'expéditeur", type: "text", required: true, defaultValue: "7185550199", placeholder: "10 chiffres" },
        { key: "receiverName", label: "Nom du bénéficiaire", type: "text", required: true, defaultValue: "MARIA GARCIA", placeholder: "PRENOM NOM" },
        { key: "countryEn", label: "Pays destination (Anglais)", type: "text", required: true, defaultValue: "Ecuador", placeholder: "Ecuador" },
        { key: "countryEs", label: "Pays destination (Espagnol)", type: "text", required: true, defaultValue: "Ecuador", placeholder: "Ecuador" },
        { key: "serviceEn", label: "Service (Anglais)", type: "text", required: true, defaultValue: "MONEY IN MINUTES", placeholder: "MONEY IN MINUTES" },
        { key: "serviceEs", label: "Service (Espagnol)", type: "text", required: true, defaultValue: "DINERO EN MINUTOS", placeholder: "DINERO EN MINUTOS" },
        { key: "availableDate", label: "Date de disponibilité (AAAA-MM-JJ)", type: "date", required: true, defaultValue: "2026-12-03", placeholder: "2026-12-03" },
        { key: "amount", label: "Montant transféré", type: "number", required: true, defaultValue: "250.00", placeholder: "250.00" },
        { key: "currency", label: "Devise d'envoi (3 lettres)", type: "text", required: true, defaultValue: "USD", placeholder: "USD" },
        { key: "fee", label: "Frais de transfert", type: "number", required: true, defaultValue: "0.00", placeholder: "0.00" },
        { key: "rate", label: "Taux de change", type: "number", required: true, defaultValue: "1.0000", placeholder: "1.0000" },
        { key: "destCurrency", label: "Devise du bénéficiaire (3 lettres)", type: "text", required: true, defaultValue: "USD", placeholder: "USD" },
      ],
      layout: {
        renderer: "wu-receipt",
        headerTitle: "WESTERN UNION — RECEIPT / RECIBO",
        headerSubtitle: "Ticket thermique 80 mm bilingue EN/ES",
        referencePrefix: "WU",
        showSignature: false,
        allowCustomClauses: false,
      },
    },
  });

  await prisma.template.upsert({
    where: { slug: "contrat-de-location" },
    update: {
      keywords: "bail location appartement maison logement proprietaire locataire loyer",
      layout: {
        headerTitle: "CONTRAT DE BAIL D'HABITATION",
        headerSubtitle: "Convention de location à usage d'habitation",
        referencePrefix: "BAIL",
        bodyTemplate:
          "Entre les soussignés :\n\nLe Bailleur : {{proprietaire}}, ci-après dénommé « le Propriétaire »,\nEt le Preneur : {{locataire}}, ci-après dénommé « le Locataire ».\n\nIl a été convenu et arrêté ce qui suit :\n\nArticle 1 — Objet et désignation\nLe Propriétaire donne en location au Locataire le bien situé à l'adresse suivante :\n{{adresse}}\n\nArticle 2 — Durée du contrat\nLe présent bail est consenti pour une durée de {{duree}}, prenant effet le {{date_debut}}.\n\nArticle 3 — Loyer\nLe loyer mensuel est fixé à la somme de {{loyer}} FCFA.\n\nArticle 4 — Conditions particulières\n{{conditions}}",
        footerText: "LES ARCHIVES — Contrat de location établi en deux exemplaires originaux",
        showSignature: true,
        signatureLeftLabel: "Le Propriétaire",
        signatureRightLabel: "Le Locataire",
        allowCustomClauses: true,
      },
    },
    create: {
      name: "Contrat de location",
      slug: "contrat-de-location",
      description:
        "Modèle de contrat de location de logement. Personnalisable (propriétaire, locataire, loyer, durée, clauses...).",
      keywords: "bail location appartement maison logement proprietaire locataire loyer",
      categoryId: catContrat.id,
      originalFileKey: "templates/contrat-location.pdf",
      temporaryPrice: 5,
      permanentPrice: 30,
      isPublished: true,
      isVisible: true,
      order: 1,
      fields: [
        { key: "proprietaire", label: "Nom du propriétaire", type: "text", required: true },
        { key: "locataire", label: "Nom du locataire", type: "text", required: true },
        { key: "adresse", label: "Adresse du bien", type: "textarea", required: true },
        { key: "loyer", label: "Montant du loyer (FCFA)", type: "number", required: true },
        { key: "duree", label: "Durée du contrat", type: "text", required: true, placeholder: "12 mois" },
        { key: "date_debut", label: "Date de début", type: "date", required: true },
        { key: "conditions", label: "Conditions particulières", type: "textarea", required: false },
      ],
      layout: {
        headerTitle: "CONTRAT DE BAIL D'HABITATION",
        headerSubtitle: "Convention de location à usage d'habitation",
        referencePrefix: "BAIL",
        bodyTemplate:
          "Entre les soussignés :\n\nLe Bailleur : {{proprietaire}}, ci-après dénommé « le Propriétaire »,\nEt le Preneur : {{locataire}}, ci-après dénommé « le Locataire ».\n\nIl a été convenu et arrêté ce qui suit :\n\nArticle 1 — Objet et désignation\nLe Propriétaire donne en location au Locataire le bien situé à l'adresse suivante :\n{{adresse}}\n\nArticle 2 — Durée du contrat\nLe présent bail est consenti pour une durée de {{duree}}, prenant effet le {{date_debut}}.\n\nArticle 3 — Loyer\nLe loyer mensuel est fixé à la somme de {{loyer}} FCFA.\n\nArticle 4 — Conditions particulières\n{{conditions}}",
        footerText: "LES ARCHIVES — Contrat de location établi en deux exemplaires originaux",
        showSignature: true,
        signatureLeftLabel: "Le Propriétaire",
        signatureRightLabel: "Le Locataire",
        allowCustomClauses: true,
      },
    },
  });

  await prisma.template.upsert({
    where: { slug: "quittance-de-loyer" },
    update: {
      keywords: "quittance loyer recu paiement mensuel bailleur locataire",
      layout: {
        headerTitle: "QUITTANCE DE LOYER",
        headerSubtitle: "Reçu officiel de paiement de loyer",
        referencePrefix: "QUIT",
        bodyTemplate:
          "Je soussigné(e) {{proprietaire}}, propriétaire du logement situé à {{adresse}}, déclare avoir reçu de Madame / Monsieur {{locataire}} la somme de {{montant}} FCFA au titre du loyer de la période : {{periode}}.\n\nPaiement effectué le {{date_paiement}}.\n\nDont quittance, sous réserve de tous droits.",
        footerText: "LES ARCHIVES — Quittance de loyer",
        showSignature: true,
        signatureLeftLabel: "Cachet / Propriétaire",
        signatureRightLabel: "Le Locataire",
        allowCustomClauses: true,
      },
    },
    create: {
      name: "Quittance de loyer",
      slug: "quittance-de-loyer",
      description: "Quittance de loyer mensuelle professionnelle prête à remettre au locataire.",
      keywords: "quittance loyer recu paiement mensuel bailleur locataire",
      categoryId: catQuittance.id,
      originalFileKey: "templates/quittance-loyer.pdf",
      temporaryPrice: 3,
      permanentPrice: 15,
      isPublished: true,
      isVisible: true,
      order: 2,
      fields: [
        { key: "proprietaire", label: "Nom du propriétaire / bailleur", type: "text", required: true },
        { key: "locataire", label: "Nom du locataire", type: "text", required: true },
        { key: "adresse", label: "Adresse du logement", type: "text", required: true },
        { key: "periode", label: "Période (mois / année)", type: "text", required: true, placeholder: "Novembre 2026" },
        { key: "montant", label: "Montant reçu (FCFA)", type: "number", required: true },
        { key: "date_paiement", label: "Date de paiement", type: "date", required: true },
      ],
      layout: {
        headerTitle: "QUITTANCE DE LOYER",
        headerSubtitle: "Reçu officiel de paiement de loyer",
        referencePrefix: "QUIT",
        bodyTemplate:
          "Je soussigné(e) {{proprietaire}}, propriétaire du logement situé à {{adresse}}, déclare avoir reçu de Madame / Monsieur {{locataire}} la somme de {{montant}} FCFA au titre du loyer de la période : {{periode}}.\n\nPaiement effectué le {{date_paiement}}.\n\nDont quittance, sous réserve de tous droits.",
        footerText: "LES ARCHIVES — Quittance de loyer",
        showSignature: true,
        signatureLeftLabel: "Cachet / Propriétaire",
        signatureRightLabel: "Le Locataire",
        allowCustomClauses: true,
      },
    },
  });

  await prisma.template.upsert({
    where: { slug: "attestation-de-travail" },
    update: {
      keywords: "attestation travail emploi employe entreprise certificat",
      layout: {
        headerTitle: "ATTESTATION DE TRAVAIL",
        headerSubtitle: "Document administratif employeur",
        referencePrefix: "ATT",
        bodyTemplate:
          "Je soussigné(e), représentant la société {{entreprise}}, atteste par la présente que Madame / Monsieur {{employe}} est employé(e) au sein de notre structure en qualité de {{poste}}, et ce depuis le {{date_embauche}}.\n\nLa présente attestation est délivrée à l'intéressé(e) pour servir et valoir ce que de droit.\n\nFait à {{lieu}}, le {{date_attestation}}.",
        footerText: "LES ARCHIVES — Attestation de travail",
        showSignature: true,
        signatureLeftLabel: "Direction / Employeur",
        signatureRightLabel: "Cachet de l'entreprise",
        allowCustomClauses: true,
      },
    },
    create: {
      name: "Attestation de travail",
      slug: "attestation-de-travail",
      description: "Attestation de travail officielle pour employé.",
      keywords: "attestation travail emploi employe entreprise certificat",
      categoryId: catAttestation.id,
      originalFileKey: "templates/attestation-travail.pdf",
      temporaryPrice: 4,
      permanentPrice: 20,
      isPublished: true,
      isVisible: true,
      order: 3,
      fields: [
        { key: "entreprise", label: "Raison sociale de l'entreprise", type: "text", required: true },
        { key: "employe", label: "Nom de l'employé", type: "text", required: true },
        { key: "poste", label: "Poste occupé", type: "text", required: true },
        { key: "date_embauche", label: "Date d'embauche", type: "date", required: true },
        { key: "lieu", label: "Lieu", type: "text", required: true },
        { key: "date_attestation", label: "Date de l'attestation", type: "date", required: true },
      ],
      layout: {
        headerTitle: "ATTESTATION DE TRAVAIL",
        headerSubtitle: "Document administratif employeur",
        referencePrefix: "ATT",
        bodyTemplate:
          "Je soussigné(e), représentant la société {{entreprise}}, atteste par la présente que Madame / Monsieur {{employe}} est employé(e) au sein de notre structure en qualité de {{poste}}, et ce depuis le {{date_embauche}}.\n\nLa présente attestation est délivrée à l'intéressé(e) pour servir et valoir ce que de droit.\n\nFait à {{lieu}}, le {{date_attestation}}.",
        footerText: "LES ARCHIVES — Attestation de travail",
        showSignature: true,
        signatureLeftLabel: "Direction / Employeur",
        signatureRightLabel: "Cachet de l'entreprise",
        allowCustomClauses: true,
      },
    },
  });

  await prisma.template.upsert({
    where: { slug: "facture-professionnelle" },
    update: {},
    create: {
      name: "Facture professionnelle",
      slug: "facture-professionnelle",
      description: "Modèle de facture commerciale avec tableau détaillé des prestations, montants en FCFA et signatures.",
      keywords: "facture devis proforma prestation vente commerce fcfa tableau",
      categoryId: catCommerce.id,
      originalFileKey: "templates/facture-pro.pdf",
      temporaryPrice: 5,
      permanentPrice: 25,
      isPublished: true,
      isVisible: true,
      order: 4,
      fields: [
        { key: "emetteur", label: "Entreprise émettrice", type: "text", required: true },
        { key: "client", label: "Client / Destinataire", type: "text", required: true },
        { key: "numero_facture", label: "Numéro de facture", type: "text", required: true, placeholder: "FAC-2026-001" },
        { key: "date_facture", label: "Date d'émission", type: "date", required: true },
        {
          key: "lignes",
          label: "Détail des prestations / articles",
          type: "table",
          required: true,
          columns: [
            { key: "designation", label: "Désignation", type: "text" },
            { key: "quantite", label: "Qté", type: "number" },
            { key: "prix_unitaire", label: "P.U (FCFA)", type: "number" },
            { key: "total", label: "Total (FCFA)", type: "number" },
          ],
        },
        { key: "total_ttc", label: "Net à payer (FCFA)", type: "number", required: true },
        { key: "modalites", label: "Modalités de paiement", type: "textarea", required: false, placeholder: "Paiement par virement ou Mobile Money sous 15 jours." },
      ],
      layout: {
        headerTitle: "FACTURE COMMERCIALE",
        headerSubtitle: "Document comptable officiel",
        referencePrefix: "FAC",
        bodyTemplate:
          "Émetteur : {{emetteur}}\nClient : {{client}}\nFacture N° : {{numero_facture}}   |   Date : {{date_facture}}\n\nNet à payer : {{total_ttc}} FCFA\nModalités de paiement : {{modalites}}",
        footerText: "LES ARCHIVES — Facture commerciale en FCFA",
        showSignature: true,
        signatureLeftLabel: "L'Émetteur (Cachet & Signature)",
        signatureRightLabel: "Pour accord / Le Client",
        allowCustomClauses: true,
      },
    },
  });

  console.log("Templates de démonstration créés.");
  console.log("Seed terminé.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
