import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seed LES ARCHIVES...");

  // Admin
  const adminHash = await bcrypt.hash(process.env.ADMIN_PASSWORD || "Admin@2026!", 12);
  const admin = await prisma.user.upsert({
    where: { phone: process.env.ADMIN_PHONE || "+22997000000" },
    update: {},
    create: {
      identifier: "ARCH-2026-00001",
      firstName: "Admin",
      lastName: "Archives",
      phone: process.env.ADMIN_PHONE || "+22997000000",
      passwordHash: adminHash,
      role: "ADMIN",
      credits: 0,
    },
  });
  console.log("Admin créé:", admin.identifier);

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
      description: "Quittances de loyer et autres",
      order: 2,
    },
  });
  const catAttestation = await prisma.category.upsert({
    where: { slug: "attestations" },
    update: {},
    create: {
      name: "Attestations",
      slug: "attestations",
      description: "Attestations diverses",
      order: 3,
    },
  });

  // Templates exemples
  await prisma.template.upsert({
    where: { slug: "contrat-de-location" },
    update: {},
    create: {
      name: "Contrat de location",
      slug: "contrat-de-location",
      description:
        "Modèle de contrat de location de logement. Personnalisable (propriétaire, locataire, loyer, durée...).",
      categoryId: catContrat.id,
      originalFileKey: "templates/contrat-location.pdf",
      temporaryPrice: 5,
      permanentPrice: 30,
      isPublished: true,
      isVisible: true,
      fields: [
        { key: "proprietaire", label: "Nom du propriétaire", type: "text", required: true },
        { key: "locataire", label: "Nom du locataire", type: "text", required: true },
        { key: "adresse", label: "Adresse du bien", type: "textarea", required: true },
        { key: "loyer", label: "Montant du loyer (FCFA)", type: "number", required: true },
        { key: "duree", label: "Durée du contrat", type: "text", required: true, placeholder: "12 mois" },
        { key: "date_debut", label: "Date de début", type: "date", required: true },
        { key: "conditions", label: "Conditions particulières", type: "textarea", required: false },
      ],
    },
  });

  await prisma.template.upsert({
    where: { slug: "quittance-de-loyer" },
    update: {},
    create: {
      name: "Quittance de loyer",
      slug: "quittance-de-loyer",
      description: "Quittance de loyer mensuelle.",
      categoryId: catQuittance.id,
      originalFileKey: "templates/quittance-loyer.pdf",
      temporaryPrice: 3,
      permanentPrice: 15,
      isPublished: true,
      isVisible: true,
      fields: [
        { key: "proprietaire", label: "Nom du propriétaire / bailleur", type: "text", required: true },
        { key: "locataire", label: "Nom du locataire", type: "text", required: true },
        { key: "adresse", label: "Adresse du logement", type: "text", required: true },
        { key: "periode", label: "Période (mois / année)", type: "text", required: true, placeholder: "Novembre 2026" },
        { key: "montant", label: "Montant reçu (FCFA)", type: "number", required: true },
        { key: "date_paiement", label: "Date de paiement", type: "date", required: true },
      ],
    },
  });

  await prisma.template.upsert({
    where: { slug: "attestation-de-travail" },
    update: {},
    create: {
      name: "Attestation de travail",
      slug: "attestation-de-travail",
      description: "Attestation de travail pour employé.",
      categoryId: catAttestation.id,
      originalFileKey: "templates/attestation-travail.pdf",
      temporaryPrice: 4,
      permanentPrice: 20,
      isPublished: true,
      isVisible: true,
      fields: [
        { key: "entreprise", label: "Raison sociale de l'entreprise", type: "text", required: true },
        { key: "employe", label: "Nom de l'employé", type: "text", required: true },
        { key: "poste", label: "Poste occupé", type: "text", required: true },
        { key: "date_embauche", label: "Date d'embauche", type: "date", required: true },
        { key: "lieu", label: "Lieu", type: "text", required: true },
        { key: "date_attestation", label: "Date de l'attestation", type: "date", required: true },
      ],
    },
  });

  console.log("Templates de démonstration créés.");
  console.log("✅ Seed terminé.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
