// ============================================================================
// MITGLIEDSANTRAG – öffentliches Formular für die Website (mitgliederantrag.pdf)
//
//   ausgefuellt: false  + alle Felder leer  ->  wird bei update_all hochgeladen,
//                                               das PDF auf der Homepage wird erneuert
//   ausgefuellt: true   ODER Daten eingetragen  ->  wird NICHT hochgeladen
//                                               (update_all warnt, alles andere geht trotzdem hoch)
//
// Anträge für echte Personen: antrag_VORLAGE.typ kopieren als antrag_<Name>.typ,
// ausfüllen, "typst compile antrag_<Name>.typ" – alles mit "antrag_" wird nie hochgeladen.
// ============================================================================

#import "template.typ": *
#import "aufnahmeantrag.typ": aufnahmeantrag

#show: template
#set document(date: none)   // ohne Datum -> PDF bleibt gleich, solange sich nichts ändert

#aufnahmeantrag(ausgefuellt: false)
