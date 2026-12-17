resource "aws_ssm_parameter" "securitygroup_id" {
  name  = "/minecraft-server/securitygroup_id"
  value = aws_security_group.minecraft_server.id
  type  = "String"
}

resource "aws_ssm_parameter" "subnet_id" {
  name  = "/minecraft-server/subnet_id"
  value = module.vpc.public_subnets[0]
  type  = "String"
}
