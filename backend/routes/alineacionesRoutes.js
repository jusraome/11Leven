const router = require('express').Router();
const controller = require('../controllers/alineacionesController');

router.get('/', controller.list);
router.get('/vista-detalle', controller.listDetailedView);
router.get('/:id', controller.get);
router.post('/', controller.create);
router.post('/:id/confirmar', controller.confirm);
router.post('/:id/jugadores', controller.addPlayer);
router.delete('/:id/jugadores/:idJugador', controller.removePlayer);
router.put('/:id', controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
