#import "template.typ": *
#import "aufnahmeantrag.typ": aufnahmeantrag

#show: template

// LEERES Formular – diese Datei liegt im öffentlichen Website-Repo.
// Ausgefüllte Anträge NIE hier eintragen, sondern im Unterordner "ausgefuellt/"
// (z. B. ausgefuellt/Nachname.typ, siehe Vorlage dort) – der Ordner wird nicht hochgeladen (.gitignore).
#aufnahmeantrag(ausgefuellt: false)
