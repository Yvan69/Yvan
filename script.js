let isEditing = false;
let editingId = null;

$(document).ready(function() {
    loadEmployes();

    $('#employeForm').on('submit', function(e) {
        e.preventDefault();
        
        const uid = $('#uid').val();
        const nom = $('#nom').val();
        const photo = $('#imageUpload')[0].files[0];
        const sexe = $('#sexe').val();
        const telephone = $('#telephone').val();

        const formData = new FormData();
        formData.append('uid', uid);
        formData.append('nom', nom);
        if (photo) {
            formData.append('photo', photo);
        }
        formData.append('sexe', sexe);
        formData.append('telephone', telephone);

        if (isEditing) {
            // Mise à jour de l'employé
            $.ajax({
                url: `/api/employes/${editingId}`,
                method: 'PUT',
                processData: false,
                contentType: false,
                data: formData,
                success: function(response) {
                    alert(response.message);
                    loadEmployes();
                    resetForm();
                },
                error: function(error) {
                    alert('Erreur : ' + error.responseJSON.message);
                }
            });
        } else {
            // Ajout d'un nouvel employé
            $.ajax({
                url: '/api/employes',
                method: 'POST',
                processData: false,
                contentType: false,
                data: formData,
                success: function(response) {
                    alert(response.message);
                    loadEmployes();
                    resetForm();
                },
                error: function(error) {
                    alert('Erreur : ' + error.responseJSON.message);
                }
            });
        }
    });
});

function loadEmployes() {
    $.get('/api/employes', function(data) {
        const employesList = $('#employesList');
        employesList.empty();
        data.forEach(employe => {
            employesList.append(`
                <tr>
                    <td>${employe.id}</td>
                    <td>${employe.uid}</td>
                    <td>${employe.nom}</td>
                    <td>${employe.sexe}</td>
                    <td>${employe.telephone}</td>
                    <td>
                        <button class="btn btn-warning" onclick="editEmploye(${employe.id})">Modifier</button>
                        <button class="btn btn-danger" onclick="deleteEmploye(${employe.id})">Supprimer</button>
                    </td>
                </tr>
            `);
        });
    });
}

function editEmploye(id) {
    $.get(`/api/employes/${id}`, function(employe) {
        $('#uid').val(employe.uid);
        $('#nom').val(employe.nom);
        $('#sexe').val(employe.sexe);
        $('#telephone').val(employe.telephone);
        $('#imagePreviewImg').attr('src', employe.photoUrl).show();
        isEditing = true;
        editingId = id;
    });
}

function resetForm() {
    $('#uid').val('');
    $('#nom').val('');
    $('#sexe').val('Homme');
    $('#telephone').val('');
    $('#imagePreviewImg').hide();
    isEditing = false;
    editingId = null;
}