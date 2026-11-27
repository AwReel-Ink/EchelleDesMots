// Relais TURN (facultatif) : à remplir seulement si la connexion échoue sur certains réseaux (4G, box…).
// Compte gratuit : https://www.metered.ca/tools/openrelay/ → Dashboard → TURN Server → « Add New Credential ».
// Copiez ici les lignes données par Metered (nom d'utilisateur et mot de passe), par exemple :
//   { urls: 'turn:standard.relay.metered.ca:80', username: 'xxxx', credential: 'yyyy' },
//   { urls: 'turn:standard.relay.metered.ca:443?transport=tcp', username: 'xxxx', credential: 'yyyy' },
// Le relais ne voit que des données chiffrées. Attention : ce fichier est public sur GitHub, donc
// n'importe qui pourrait utiliser votre quota ; en cas d'abus, supprimez l'identifiant dans Metered.
export const TURN = [
];
