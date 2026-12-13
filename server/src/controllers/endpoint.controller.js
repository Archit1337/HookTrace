import * as endpointService from '../services/endpoint.service.js';
import { publicBaseUrl } from '../utils/baseUrl.js';

const dto = (req, endpoint, stats) => endpointService.toEndpointDTO(endpoint, publicBaseUrl(req), stats);

export async function create(req, res) {
  const { endpoint, plainSecret } = await endpointService.createEndpoint(req.user._id, req.validated.body);
  res.status(201).json({
    success: true,
    // signingSecret is only ever included here and in rotate-secret.
    data: { endpoint: dto(req, endpoint), signingSecret: plainSecret },
  });
}

export async function list(req, res) {
  const rows = await endpointService.listEndpoints(req.user._id);
  res.json({ success: true, data: { endpoints: rows.map(({ endpoint, stats }) => dto(req, endpoint, stats)) } });
}

export async function getOne(req, res) {
  const endpoint = await endpointService.findOwnedEndpoint(req.user._id, req.validated.params.id);
  const stats = await endpointService.getEndpointStats(endpoint);
  res.json({ success: true, data: { endpoint: dto(req, endpoint, stats) } });
}

export async function update(req, res) {
  const endpoint = await endpointService.updateEndpoint(req.user._id, req.validated.params.id, req.validated.body);
  const stats = await endpointService.getEndpointStats(endpoint);
  res.json({ success: true, data: { endpoint: dto(req, endpoint, stats) } });
}

export async function rotateSecret(req, res) {
  const { endpoint, plainSecret } = await endpointService.rotateSecret(req.user._id, req.validated.params.id);
  res.json({ success: true, data: { endpoint: dto(req, endpoint), signingSecret: plainSecret } });
}

export async function removeSecret(req, res) {
  const endpoint = await endpointService.removeSecret(req.user._id, req.validated.params.id);
  res.json({ success: true, data: { endpoint: dto(req, endpoint) } });
}

export async function remove(req, res) {
  const result = await endpointService.deleteEndpoint(req.user._id, req.validated.params.id);
  res.json({ success: true, data: result });
}
