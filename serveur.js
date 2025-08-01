const express = require("express");
const bodyParser = require("body-parser");
const mysql = require("mysql");
const multer = require("multer");
const path = require("path");
const fetch = require("node-fetch").default;
const bcrypt = require("bcrypt");
const saltRounds = 10;

const app = express();
const port = 3000;

// Configuration de multer pour stocker les fichiers uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});

const upload = multer({ storage: storage });

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static("uploads"));

let db;

function handleDisconnect() {
  db = mysql.createConnection({
    host: "localhost",
    user: "Yvan",
    password: "bananepile89",
    database: "serveurscan",
  });

  db.connect((err) => {
    if (err) {
      console.error("Erreur de connexion à MySQL:", err);
      setTimeout(handleDisconnect, 2000);
    } else {
      console.log("Connecté à la base de données MySQL!");
    }
  });

  db.on("error", (err) => {
    console.error("Erreur MySQL:", err);
    if (err.code === "PROTOCOL_CONNECTION_LOST") {
      handleDisconnect();
    }
  });
}

handleDisconnect();

let lastUID = "";

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "authentification.html"));
});

app.post("/authenticate", (req, res) => {
  const { username, password } = req.body;

  db.query(
    "SELECT * FROM administrateurs WHERE nom = ?",
    [username],
    async (err, results) => {
      if (err) {
        console.error("Erreur lors de la requête :", err);
        return res.status(500).json({ message: "Erreur interne du serveur" });
      }

      if (results.length === 0) {
        return res
          .status(401)
          .json({ message: "Nom d'utilisateur ou mot de passe incorrect." });
      }

      const admin = results[0];

      // Exception pour Yvan - comparaison directe sans bcrypt
      if (admin.nom === "Yvan") {
        if (password === admin.mot_de_passe) {
          return res.status(200).json({ message: "Authentifié" });
        } else {
          return res
            .status(401)
            .json({ message: "Nom d'utilisateur ou mot de passe incorrect." });
        }
      }
      // Pour tous les autres administrateurs, utilisation de bcrypt
      else {
        const match = await bcrypt.compare(password, admin.mot_de_passe);
        if (!match) {
          return res
            .status(401)
            .json({ message: "Nom d'utilisateur ou mot de passe incorrect." });
        }
        res.status(200).json({ message: "Authentifié" });
      }
    }
  );
});

// Endpoint pour réinitialiser le mot de passe
app.post("/validateHint", (req, res) => {
  const { username, hint } = req.body;

  db.query(
    "SELECT * FROM administrateurs WHERE nom = ?",
    [username],
    (err, results) => {
      if (err) {
        console.error("Erreur lors de la requête :", err);
        return res.status(500).json({ message: "Erreur interne du serveur" });
      }

      if (results.length === 0) {
        return res
          .status(404)
          .json({ message: "Nom d'utilisateur ou indice incorrect." });
      }

      const admin = results[0];
      if (admin.indice !== hint) {
        return res
          .status(404)
          .json({ message: "Nom d'utilisateur ou indice incorrect." });
      }
      res.status(200).json({ message: "Indice valide" });
    }
  );
});

// Endpoint pour changer le mot de passe
app.post("/changePassword", async (req, res) => {
  const { username, newPassword } = req.body;

  try {
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

    db.query(
      "UPDATE administrateurs SET mot_de_passe = ? WHERE nom = ?",
      [hashedPassword, username],
      (err) => {
        if (err) {
          return res
            .status(500)
            .json({ error: "Erreur lors du changement de mot de passe." });
        }
        res.status(200).json({ message: "Mot de passe changé avec succès." });
      }
    );
  } catch (err) {
    return res
      .status(500)
      .json({ error: "Erreur lors du hachage du mot de passe." });
  }
});

// Endpoint pour valider le mot de passe du super administrateur
app.post("/validateSuperAdminPassword", (req, res) => {
  const { password } = req.body;

  db.query(
    "SELECT mot_de_passe FROM administrateurs WHERE nom = ?",
    ["Yvan"],
    (err, results) => {
      if (err) {
        return res.status(500).json({ message: "Erreur interne du serveur" });
      }

      if (results.length === 0) {
        return res.status(404).json({ message: "Administrateur non trouvé." });
      }

      const adminPassword = results[0].mot_de_passe;

      if (password === adminPassword) {
        return res.status(200).json({ message: "Mot de passe valide." });
      } else {
        return res.status(401).json({ message: "Mot de passe incorrect." });
      }
    }
  );
});

// Endpoint pour ajouter un compte administrateur
app.post("/addAdminAccount", async (req, res) => {
  const { username, password, hint } = req.body;

  try {
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Vérifiez si l'utilisateur existe déjà
    db.query(
      "SELECT * FROM administrateurs WHERE nom = ?",
      [username],
      (err, results) => {
        if (err) {
          return res.status(500).json({ message: "Erreur interne du serveur" });
        }

        if (results.length > 0) {
          return res
            .status(400)
            .json({ message: "Le nom d'utilisateur est déjà pris." });
        }

        // Insérer le nouvel administrateur
        db.query(
          "INSERT INTO administrateurs (nom, mot_de_passe, indice) VALUES (?, ?, ?)",
          [username, hashedPassword, hint],
          (err) => {
            if (err) {
              return res
                .status(500)
                .json({ error: "Erreur lors de la création du compte." });
            }
            res.json({ message: "Compte administrateur créé avec succès." });
          }
        );
      }
    );
  } catch (err) {
    return res
      .status(500)
      .json({ error: "Erreur lors du hachage du mot de passe." });
  }
});

//Endpoint pour afficher les administrateurs
app.get("/getAdmins", (req, res) => {
  db.query("SELECT nom FROM administrateurs", (err, results) => {
    if (err) {
      return res.status(500).json({ error: "Erreur de base de données" });
    }
    res.json(results);
  });
});

//Endpoint pour supprimer un administrateur
app.post("/deleteAdmin", (req, res) => {
  const { username } = req.body;

  db.query("DELETE FROM administrateurs WHERE nom = ?", [username], (err) => {
    if (err) {
      return res
        .status(500)
        .json({ error: "Erreur lors de la suppression de l'administrateur." });
    }
    res.json({ message: "Administrateur supprimé avec succès." });
  });
});

//Endpoint pour supprimer un employé
app.delete("/deleteEmployee/:uid", (req, res) => {
  const uid = req.params.uid;

  db.query("DELETE FROM employes WHERE uid = ?", [uid], (err) => {
    if (err) {
      return res
        .status(500)
        .json({ error: "Erreur lors de la suppression de l'employé." });
    }
    res.json({ message: "Employé et ses scans supprimés avec succès." });
  });
});

// Endpoint pour recevoir les UID des scans
app.post("/data", (req, res) => {
  const uid = req.body.uid;
  const ipAddress = req.ip;

  if (!uid) {
    logAccessAttempt(uid, "UID non fourni", ipAddress);
    return res.status(400).json({ message: "UID non fourni" });
  }

  lastUID = uid;

  db.query("SELECT * FROM employes WHERE uid = ?", [uid], (err, results) => {
    if (err) {
      console.error("Erreur dans la requête SQL :", err);
      return res.status(500).json({ error: "Erreur de base de données" });
    }

    if (results.length > 0) {
      const employe = results[0];

      // Vérifier si la carte est bloquée
      if (employe.carte_bloquee) {
        logAccessAttempt(uid, "Accès refusé : carte bloquée", ipAddress);
        return res
          .status(403)
          .json({ message: "Accès refusé : carte bloquée" });
      }

      const employeNom = employe.nom;
      const now = new Date();
      const today = now.toISOString().split("T")[0];

      // Vérifier les scans existants pour aujourd'hui
      db.query(
        "SELECT * FROM scans WHERE employe_nom = ? AND DATE(heure_arrivee) = ?",
        [employeNom, today],
        (err, scanResults) => {
          if (err) {
            return res.status(500).json({ error: "Erreur de base de données" });
          }

          if (scanResults.length >= 2) {
            //return res.status(400).json({ message: 'Limite de scans atteinte pour aujourd\'hui' });
            res.json({
              message: "ERREUR",
              detail: "Limite de scans atteinte pour aujourd'hui",
            });
          }

          if (scanResults.length === 0) {
            // Enregistrer le scan d'arrivée
            db.query(
              "INSERT INTO scans (employe_nom, heure_arrivee) VALUES (?, ?)",
              [employeNom, now],
              (err) => {
                if (err) {
                  return res
                    .status(500)
                    .json({ error: "Erreur de base de données" });
                }
                res.json({
                  message: "SUCCES",
                  detail: "Scan d'arrivée enregistré",
                });
              }
            );
          } else {
            if (scanResults[0].heure_depart) {
              return res.status(400).json({
                message: "Scan de départ déjà enregistré pour aujourd'hui",
              });
            }

            // Enregistrer le scan de départ
            db.query(
              "UPDATE scans SET heure_depart = ? WHERE employe_nom = ? AND DATE(heure_arrivee) = ?",
              [now, employeNom, today],
              (err) => {
                if (err) {
                  return res
                    .status(500)
                    .json({ error: "Erreur de base de données" });
                }
                res.json({
                  message: "SUCCES",
                  detail: "Scan de départ enregistré",
                });
              }
            );
          }
        }
      );
    } else {
      // Logger la tentative d'accès refusé
      logAccessAttempt(uid, "UID non autorisé", ipAddress);
      res.status(404).json({ message: "UID non autorisé" });
    }
  });
});

// Endpoint pour obtenir le dernier UID reçu
app.get("/last-uid", (req, res) => {
  res.json({ lastUID: lastUID });
});

// Fonction pour logger les tentatives d'accès
function logAccessAttempt(uid, message, ipAddress) {
  db.query(
    "INSERT INTO logs (uid, message, ip_address) VALUES (?, ?, ?)",
    [uid, message, ipAddress],
    (err) => {
      if (err) {
        console.error("Erreur lors de l'enregistrement du log:", err);
      }
    }
  );
}

// Endpoint pour ajouter un nouvel employé
app.post("/addEmployee", upload.single("image"), (req, res) => {
  const { uid, nom, telephone, sexe } = req.body;
  const imagePath = req.file ? req.file.path : null;

  if (!uid || !nom || !telephone || !sexe || !imagePath) {
    return res.status(400).json({ message: "Tous les champs sont requis" });
  }

  // Vérifiez si l'UID existe déjà
  db.query("SELECT * FROM employes WHERE uid = ?", [uid], (err, uidResults) => {
    if (err) {
      return res.status(500).json({ error: "Erreur de base de données" });
    }
    if (uidResults.length > 0) {
      return res.status(400).json({ message: "Cet UID est déjà utilisé." });
    }

    // Vérifiez si le nom existe déjà
    db.query(
      "SELECT * FROM employes WHERE nom = ?",
      [nom],
      (err, nameResults) => {
        if (err) {
          return res.status(500).json({ error: "Erreur de base de données" });
        }
        if (nameResults.length > 0) {
          return res
            .status(400)
            .json({ message: "Ce nom est déjà utilisé par un autre employé." });
        }

        // Stocker le chemin de l'image plutôt que le contenu
        db.query(
          "INSERT INTO employes (uid, nom, telephone, sexe, image, carte_bloquee) VALUES (?, ?, ?, ?, ?, ?)",
          [uid, nom, telephone, sexe, imagePath, false],
          (err) => {
            if (err) {
              return res
                .status(500)
                .json({ error: "Erreur de base de données" });
            }
            res.json({ message: "Employé ajouté avec succès" });
          }
        );
      }
    );
  });
});

// Endpoint pour récupérer tous les employés
app.get("/getEmployees", (req, res) => {
  db.query("SELECT * FROM employes", (err, results) => {
    if (err) {
      return res.status(500).json({ error: "Erreur de base de données" });
    }
    res.json(results);
  });
});

// Endpoint pour modifier les informations d'un employé
app.put("/updateEmployee/:uid", upload.single("image"), (req, res) => {
  const { uid } = req.params;
  const { nom, telephone, sexe } = req.body;
  const imagePath = req.file ? req.file.path : null;

  if (!nom || !telephone || !sexe) {
    return res.status(400).json({ message: "Tous les champs sont requis" });
  }

  // Vérifiez si le nouveau nom est déjà utilisé par un autre employé
  db.query(
    "SELECT * FROM employes WHERE nom = ? AND uid != ?",
    [nom, uid],
    (err, results) => {
      if (err) {
        return res.status(500).json({ error: "Erreur de base de données" });
      }
      if (results.length > 0) {
        return res
          .status(400)
          .json({ message: "Ce nom est déjà utilisé par un autre employé." });
      }

      let query = "UPDATE employes SET nom = ?, telephone = ?, sexe = ?";
      const params = [nom, telephone, sexe];

      if (imagePath) {
        query += ", image = ?";
        params.push(imagePath);
      }

      query += " WHERE uid = ?";
      params.push(uid);

      db.query(query, params, (err) => {
        if (err) {
          return res.status(500).json({ error: "Erreur de base de données" });
        }
        res.json({
          message: "Informations de l'employé mises à jour avec succès",
        });
      });
    }
  );
});

// Endpoint pour bloquer une carte
app.post("/blockCard/:uid", (req, res) => {
  const { uid } = req.params;

  db.query(
    "UPDATE employes SET carte_bloquee = TRUE WHERE uid = ?",
    [uid],
    (err) => {
      if (err) {
        return res.status(500).json({ error: "Erreur de base de données" });
      }
      res.json({ message: "Carte bloquée avec succès" });
    }
  );
});

// Endpoint pour débloquer une carte
app.post("/unblockCard/:uid", (req, res) => {
  const { uid } = req.params;

  db.query(
    "UPDATE employes SET carte_bloquee = FALSE WHERE uid = ?",
    [uid],
    (err) => {
      if (err) {
        return res.status(500).json({ error: "Erreur de base de données" });
      }
      res.json({ message: "Carte débloquée avec succès" });
    }
  );
});

// Endpoint pour récupérer tous les scans
app.get("/getScans", (req, res) => {
  db.query("SELECT * FROM scans", (err, results) => {
    if (err) {
      return res.status(500).json({ error: "Erreur de base de données" });
    }
    res.json(results);
  });
});

// Endpoint pour récupérer les statistiques
app.get("/getStatistics", (req, res) => {
  const statistics = {};

  db.query(
    "SELECT COUNT(*) AS totalEmployees FROM employes",
    (err, results) => {
      if (err) return res.status(500).send(err);
      statistics.totalEmployees = results[0].totalEmployees;

      db.query(
        "SELECT COUNT(*) AS blockedEmployees FROM employes WHERE carte_bloquee = 1",
        (err, results) => {
          if (err) return res.status(500).send(err);
          statistics.blockedEmployees = results[0].blockedEmployees;

          db.query(
            "SELECT COUNT(*) AS scansToday FROM scans WHERE DATE(heure_arrivee) = CURDATE()",
            (err, results) => {
              if (err) return res.status(500).send(err);
              statistics.scansToday = results[0].scansToday;

              db.query(
                "SELECT DATE(heure_arrivee) AS date, COUNT(*) AS count FROM scans GROUP BY DATE(heure_arrivee) ORDER BY DATE(heure_arrivee)",
                (err, results) => {
                  if (err) return res.status(500).send(err);
                  statistics.scanData = results;
                  res.json(statistics);
                }
              );
            }
          );
        }
      );
    }
  );
});

// Endpoint pour obtenir les informations de l'ESP32
app.get("/esp32-info", (req, res) => {
  const esp32Ip = "http://192.168.1.101/info";

  fetch(esp32Ip)
    .then((response) => {
      if (!response.ok) {
        throw new Error("Erreur de réseau");
      }
      return response.json();
    })
    .then((data) => {
      res.json(data);
    })
    .catch((error) => {
      res.status(500).json({
        message: "Erreur lors de la récupération des informations de l'ESP32",
      });
    });
});

// Endpoint pour actualiser l'ESP32
app.post("/refresh-esp32", (req, res) => {
  const esp32Ip = "http://192.168.1.101/restart";

  fetch(esp32Ip, { method: "POST" })
    .then((response) => {
      if (!response.ok) {
        throw new Error("Erreur lors de l'appel à l'ESP32");
      }
      return response.json();
    })
    .then((data) => {
      res.status(200).json({ message: "ESP32 redémarré avec succès." });
    })
    .catch((error) => {
      console.error("Erreur lors de l'actualisation de l'ESP32:", error);
      res
        .status(500)
        .json({ message: "Erreur lors de l'actualisation de l'ESP32." });
    });
});

app.get("/getLogs", (req, res) => {
  db.query("SELECT * FROM logs ORDER BY timestamp DESC", (err, results) => {
    if (err) {
      return res.status(500).json({ error: "Erreur de base de données" });
    }
    res.json(results);
  });
});

// Gestion des erreurs globales
app.use((err, req, res, next) => {
  console.error("Erreur non gérée :", err);
  res.status(500).json({ message: "Erreur interne du serveur" });
});

// Démarrer le serveur
app.listen(port, "0.0.0.0", () => {
  console.log(`Serveur en cours d'exécution sur http://0.0.0.0:${port}`);
});
