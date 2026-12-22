// ============================================================================
// MITGLIEDSANTRAG – öffentliches Formular für die Website (mitgliederantrag.pdf)
//
//   ausgefuellt: false  + alle Felder leer  ->  wird bei update_all hochgeladen,
//                                               das PDF auf der Homepage wird erneuert
//   ausgefuellt: true   ODER Daten eingetragen  ->  wird NICHT hochgeladen
//                                               (update_all warnt, alles andere geht trotzdem hoch)
//
// Anträge für echte Personen: Kopie in den Ordner "ausgefuellt/" legen
// (z. B. ausgefuellt/Nachname.typ) – dieser Ordner wird nie hochgeladen.
// ============================================================================

#import "template.typ": *
#import "aufnahmeantrag.typ": aufnahmeantrag

#show: template

#aufnahmeantrag(ausgefuellt: false)
