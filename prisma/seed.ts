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

  // Catégorie principale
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

  // Templates publiés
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

  console.log("Templates initialisés (BCP + Western Union).");
  console.log("Seed terminé.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
